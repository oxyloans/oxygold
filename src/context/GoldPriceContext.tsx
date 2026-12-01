import React, { createContext, useCallback, useContext, useState, useEffect, useRef } from 'react';

interface GoldPriceContextType {
  buyPrice: number;
  sellPrice: number;
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
  ensureStarted?: () => void;
}

let BASE_URL = ''; // This will be set from Config
let userType = "prod"; // default to local
if(userType === "local") {
    BASE_URL = "http://65.0.147.157:9900/api";
}
else {
    BASE_URL = "https://meta.oxyloans.com/api";
}


const GoldPriceContext = createContext<GoldPriceContextType | undefined>(undefined);

const BUY_API = `${BASE_URL}/marketing-service/campgin/mmtc-pamp?type=goldBuy`;
const SELL_API = `${BASE_URL}/marketing-service/campgin/mmtc-pamp?type=goldSell`;
const REFRESH_INTERVAL = 60000; // 60 seconds - refresh every minute
const API_TIMEOUT = 10000; // 10 seconds timeout
const DEFAULT_PRICE = 16236;

export const GoldPriceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [buyPrice, setBuyPrice] = useState(DEFAULT_PRICE);
  const [sellPrice, setSellPrice] = useState(DEFAULT_PRICE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const intervalRef = useRef<number | null>(null);

  const ensureStarted = useCallback(() => {
    setStarted(true);
  }, []);

  const fetchWithTimeout = (url: string, timeout: number = API_TIMEOUT): Promise<Response> => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('Request timeout'));
      }, timeout);

      fetch(url, { 
        method: 'GET', 
        headers: { 'Content-Type': 'application/json' }
      })
        .then(response => {
          clearTimeout(timer);
          resolve(response);
        })
        .catch(err => {
          clearTimeout(timer);
          reject(err);
        });
    });
  };

  const fetchPrices = async () => {
    try {
      const [buyRes, sellRes] = await Promise.all([
        fetchWithTimeout(BUY_API),
        fetchWithTimeout(SELL_API),
      ]);

      if (!buyRes.ok || !sellRes.ok) {
        throw new Error(`API Error: ${buyRes.status} / ${sellRes.status}`);
      }

      const buyData = await buyRes.json();
      const sellData = await sellRes.json();

      if (import.meta.env.DEV) {
        console.log('Buy API Response:', buyData);
        console.log('Sell API Response:', sellData);
      }

      const buyDataObj = Array.isArray(buyData?.data) ? buyData?.data?.[0] : buyData?.data;
      const sellDataObj = Array.isArray(sellData?.data) ? sellData?.data?.[0] : sellData?.data;

      const buyPriceValue = buyDataObj?.preTaxAmount;
      const sellPriceValue = sellDataObj?.preTaxAmount;

      let priceUpdated = false;

      if (buyPriceValue && !isNaN(parseFloat(buyPriceValue))) {
        const parsedBuyPrice = parseFloat(buyPriceValue);
        setBuyPrice(parsedBuyPrice);
        priceUpdated = true;
      }

      if (sellPriceValue && !isNaN(parseFloat(sellPriceValue))) {
        const parsedSellPrice = parseFloat(sellPriceValue);
        setSellPrice(parsedSellPrice);
        priceUpdated = true;
      }

      if (priceUpdated) {
        setLastUpdated(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setError(null);
      }

      setLoading(false);
    } catch (err: unknown) {
      if (import.meta.env.DEV) {
        console.warn('Price fetch using fallback values:', err);
      }
      const errorMsg = err instanceof Error ? err.message : 'Failed to fetch prices';
      
      // Only set error on first load, not on refresh failures
      if (loading) {
        setError(errorMsg);
      }
      
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!started) return;

    // Initial fetch only once a page consumes useGoldPrice()
    fetchPrices();

    // Set up interval for periodic updates
    intervalRef.current = window.setInterval(fetchPrices, REFRESH_INTERVAL);

    // Cleanup
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [started]);

  return (
    <GoldPriceContext.Provider value={{ buyPrice, sellPrice, loading, error, lastUpdated, ensureStarted }}>
      {children}
    </GoldPriceContext.Provider>
  );
};

export const useGoldPrice = (): GoldPriceContextType => {
  const context = useContext(GoldPriceContext);
  if (!context) {
    throw new Error('useGoldPrice must be used within GoldPriceProvider');
  }
  const { ensureStarted } = context;
  useEffect(() => {
    ensureStarted?.();
  }, [ensureStarted]);
  return context;
};

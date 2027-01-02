import React, { useEffect, useMemo, useState } from 'react';
import {
    LayoutDashboard,
    ShoppingBag,
    Banknote,
    CreditCard,
    Wallet,
    CalendarDays,
    RefreshCw,
    TrendingUp,
    AlertCircle,
    Eye,
    User,
    MapPin,
    Box,
    PieChart as PieChartIcon,
    BarChart3,
    Filter,
} from 'lucide-react';
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    PieChart,
    Pie,
    Cell,
} from 'recharts';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import {
    fetchPaymentModeSummary,
    fetchActiveOrders,
    PaymentModeSummary,
    AdminOrder,
} from '../services/adminService';
import { formatCurrency } from '../helpers';

const getTodayYMD = () => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const getDaysAgoYMD = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const Dashboard: React.FC = () => {
    const [loading, setLoading] = useState(false);
    const [summary, setSummary] = useState<PaymentModeSummary | null>(null);
    const [orders, setOrders] = useState<AdminOrder[]>([]);
    const [totalElements, setTotalElements] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [currentPage, setCurrentPage] = useState(0);
    const pageSize = 5;

    const [startDate, setStartDate] = useState(getDaysAgoYMD(30));
    const [endDate, setEndDate] = useState(getTodayYMD());

    const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [chartMetric, setChartMetric] = useState<'revenue' | 'orders'>('revenue');

    const loadDashboard = async (page = currentPage, size = pageSize) => {
        if (startDate > endDate) return;
        setLoading(true);
        try {
            const [summaryRes, ordersRes] = await Promise.all([
                fetchPaymentModeSummary(startDate, endDate),
                fetchActiveOrders(page, size),
            ]);
            setSummary(summaryRes);
            setOrders(ordersRes.content || []);
            setTotalElements(ordersRes.totalElements || 0);
            setTotalPages(ordersRes.totalPages || 0);
        } catch (error) {
            console.error('Dashboard load failed:', error);
            setSummary(null);
            setOrders([]);
            setTotalElements(0);
            setTotalPages(0);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDashboard(currentPage, pageSize);
    }, [currentPage, pageSize]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleApplyFilter = () => {
        setCurrentPage(0);
        loadDashboard(0, pageSize);
    };

    // Normalize payment modes from allModes (including WALLET, CASHFREE, COD, etc.)
    const normalizedModes = useMemo(() => {
        if (!summary) return [];
        const rawModes =
            summary.allModes && summary.allModes.length > 0
                ? summary.allModes
                : [
                      ...(summary.cashfreeOrders || summary.cashfreeRevenue
                          ? [{ paymentMode: 'CASHFREE', totalOrders: summary.cashfreeOrders || 0, totalRevenue: summary.cashfreeRevenue || 0 }]
                          : []),
                      ...(summary.codOrders || summary.codRevenue
                          ? [{ paymentMode: 'COD', totalOrders: summary.codOrders || 0, totalRevenue: summary.codRevenue || 0 }]
                          : []),
                  ];

        const palette: Record<string, { label: string; color: string }> = {
            CASHFREE: { label: 'Cashfree (Online)', color: '#6366F1' },
            WALLET: { label: 'Wallet', color: '#10B981' },
            COD: { label: 'Cash on Delivery', color: '#F59E0B' },
        };

        return rawModes.map((m, idx) => {
            const key = String(m.paymentMode || 'OTHER').toUpperCase();
            const fallbackColors = ['#0EA5E9', '#EC4899', '#8B5CF6'];
            const meta = palette[key] || {
                label: key,
                color: fallbackColors[idx % fallbackColors.length],
            };
            return {
                key,
                name: meta.label,
                orders: Number(m.totalOrders || 0),
                revenue: Number(m.totalRevenue || 0),
                color: meta.color,
            };
        });
    }, [summary]);

    // Calculate aggregated stats
    const stats = useMemo(() => {
        const allOrdersCount = normalizedModes.reduce((acc, item) => acc + item.orders, 0);
        const allRevenue = normalizedModes.reduce((acc, item) => acc + item.revenue, 0);
        const avgOrderVal = allOrdersCount > 0 ? allRevenue / allOrdersCount : 0;

        const walletMode = normalizedModes.find((m) => m.key === 'WALLET');
        const cashfreeOrders = summary?.cashfreeOrders ?? normalizedModes.find((m) => m.key === 'CASHFREE')?.orders ?? 0;
        const cashfreeRevenue = summary?.cashfreeRevenue ?? normalizedModes.find((m) => m.key === 'CASHFREE')?.revenue ?? 0;
        const cashfreeShare = allOrdersCount > 0 ? ((cashfreeOrders / allOrdersCount) * 100).toFixed(1) : '0.0';
        const walletOrders = walletMode?.orders ?? 0;
        const walletRevenue = walletMode?.revenue ?? 0;
        const walletShare = allOrdersCount > 0 ? ((walletOrders / allOrdersCount) * 100).toFixed(1) : '0.0';

        return [
            {
                label: 'Total Orders',
                value: `${allOrdersCount.toLocaleString('en-IN')}`,
                subtitle: `${totalElements} active in queue`,
                icon: <ShoppingBag size={20} />,
                color: 'bg-blue-50 text-blue-600 border-blue-100',
            },
            {
                label: 'Total Revenue',
                value: formatCurrency(allRevenue),
                subtitle: `${startDate} to ${endDate}`,
                icon: <Banknote size={20} />,
                color: 'bg-emerald-50 text-emerald-600 border-emerald-100',
            },
            {
                label: 'Cashfree Online',
                value: `${cashfreeOrders.toLocaleString('en-IN')} orders`,
                subtitle: `${formatCurrency(cashfreeRevenue)} (${cashfreeShare}%)`,
                icon: <CreditCard size={20} />,
                color: 'bg-indigo-50 text-indigo-600 border-indigo-100',
            },
            {
                label: 'Wallet Orders',
                value: `${walletOrders.toLocaleString('en-IN')} orders`,
                subtitle: `${formatCurrency(walletRevenue)} (${walletShare}%)`,
                icon: <Wallet size={20} />,
                color: 'bg-violet-50 text-violet-600 border-violet-100',
            },
            {
                label: 'Avg Order Value',
                value: formatCurrency(avgOrderVal),
                subtitle: 'Revenue per order',
                icon: <TrendingUp size={20} />,
                color: 'bg-teal-50 text-teal-600 border-teal-100',
            },
        ];
    }, [normalizedModes, summary, totalElements, startDate, endDate]);

    // Data for Payment Mode Bar Chart
    const paymentModeChartData = useMemo(() => {
        return normalizedModes.map((m) => ({
            name: m.name,
            orders: m.orders,
            revenue: m.revenue,
            fill: m.color,
        }));
    }, [normalizedModes]);

    // Data for Payment Pie Chart
    const pieChartData = useMemo(() => {
        const total = normalizedModes.reduce((acc, m) => acc + m.orders, 0);
        if (total === 0) return [];
        return normalizedModes
            .filter((m) => m.orders > 0)
            .map((m) => ({
                name: m.name,
                value: m.orders,
                revenue: m.revenue,
                share: (m.orders / total) * 100,
                color: m.color,
            }));
    }, [normalizedModes]);

    const totalModeOrders = useMemo(
        () => normalizedModes.reduce((acc, m) => acc + m.orders, 0),
        [normalizedModes]
    );

    const getStatusBadgeClass = (status: string) => {
        const s = (status || '').toLowerCase();
        if (s.includes('success') || s.includes('confirmed') || s.includes('completed')) {
            return 'bg-emerald-50 text-emerald-700 border-emerald-200';
        }
        if (s.includes('pending') || s.includes('processing')) {
            return 'bg-amber-50 text-amber-700 border-amber-200';
        }
        if (s.includes('fail') || s.includes('cancel')) {
            return 'bg-rose-50 text-rose-700 border-rose-200';
        }
        return 'bg-slate-50 text-slate-600 border-slate-200';
    };

    const formatDateStr = (dateString?: string | null) => {
        if (!dateString) return '—';
        try {
            return new Date(dateString).toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch {
            return dateString;
        }
    };

    const openOrderDetails = (order: AdminOrder) => {
        setSelectedOrder(order);
        setIsModalOpen(true);
    };

    return (
        <div className="space-y-6 pb-8">
            {/* Header & Controls */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                    <div className="flex items-center gap-2">
                        <LayoutDashboard className="text-emerald-600 shrink-0" size={24} />
                        <h1 className="text-xl font-bold text-slate-800 tracking-tight">Dashboard Overview</h1>
                    </div>
                    <p className="text-[12px] sm:text-[13px] text-slate-400 font-medium mt-0.5 tracking-tight">
                        Live sales metrics, payment mode analytics, and recent orders overview
                    </p>
                </div>

                {/* Filter Toolbar */}
                <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[12px] font-medium text-slate-600 hover:border-emerald-300 transition-all flex-1 sm:flex-none">
                        <CalendarDays size={14} className="text-emerald-600 shrink-0" />
                        <input
                            type="date"
                            value={startDate}
                            max={endDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="border-none outline-none bg-transparent text-slate-700 font-semibold cursor-pointer w-full min-w-0"
                        />
                    </label>
                    <span className="text-slate-400 font-bold hidden sm:inline">-</span>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-[12px] font-medium text-slate-600 hover:border-emerald-300 transition-all flex-1 sm:flex-none">
                        <CalendarDays size={14} className="text-emerald-600 shrink-0" />
                        <input
                            type="date"
                            value={endDate}
                            min={startDate}
                            max={getTodayYMD()}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="border-none outline-none bg-transparent text-slate-700 font-semibold cursor-pointer w-full min-w-0"
                        />
                    </label>
                    <Button
                        variant="primary"
                        size="md"
                        onClick={handleApplyFilter}
                        disabled={startDate > endDate || loading}
                        className="w-full sm:w-auto"
                    >
                        <Filter size={14} /> Apply
                    </Button>
                </div>
            </div>

            {startDate > endDate && (
                <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-100 rounded-xl text-rose-600 text-xs font-semibold">
                    <AlertCircle size={15} /> Start date must be on or before end date.
                </div>
            )}

            {/* KPI Executive Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
                {stats.map((stat, index) => (
                    <div
                        key={index}
                        className="bg-white p-4 rounded-xl border border-slate-100 shadow-xs flex flex-col justify-between hover:border-emerald-200 hover:shadow-md transition-all duration-200 group"
                    >
                        <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">
                                {stat.label}
                            </span>
                            <div className={`w-9 h-9 ${stat.color} rounded-lg flex items-center justify-center border shrink-0 transition-transform group-hover:scale-110`}>
                                {stat.icon}
                            </div>
                        </div>
                        <div>
                            <span className="text-xl font-bold text-slate-800 tracking-tight block truncate">
                                {stat.value}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-400 mt-0.5 block truncate">
                                {stat.subtitle}
                            </span>
                        </div>
                    </div>
                ))}
            </div>

            {/* Analytics & Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Payment Mode Analytics Bar Chart */}
                <div className="lg:col-span-2 bg-white rounded-xl border border-slate-100 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 border-b border-slate-100 pb-3">
                        <div>
                            <div className="flex items-center gap-2">
                                <BarChart3 size={18} className="text-emerald-600" />
                                <h3 className="text-[14px] font-bold text-slate-800">Payment Modes Analytics</h3>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                                Compare Revenue &amp; Order volume across all active payment modes
                            </p>
                        </div>
                        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                            <button
                                type="button"
                                onClick={() => setChartMetric('revenue')}
                                className={`px-3 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                                    chartMetric === 'revenue'
                                        ? 'bg-white text-emerald-700 shadow-xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Revenue (₹)
                            </button>
                            <button
                                type="button"
                                onClick={() => setChartMetric('orders')}
                                className={`px-3 py-1 text-[11px] font-bold rounded transition-all cursor-pointer ${
                                    chartMetric === 'orders'
                                        ? 'bg-white text-emerald-700 shadow-xs'
                                        : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                Orders Count
                            </button>
                        </div>
                    </div>

                    <div className="h-[260px] w-full">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-medium">
                                <RefreshCw className="animate-spin mr-2" size={16} /> Loading charts...
                            </div>
                        ) : paymentModeChartData.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs font-medium">
                                <PieChartIcon size={28} className="text-slate-300 mb-2" />
                                No payment data available for this range
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={paymentModeChartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F1F5F9" />
                                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                                    <YAxis
                                        tick={{ fontSize: 11, fill: '#64748B' }}
                                        tickFormatter={(val) =>
                                            chartMetric === 'revenue' ? `₹${(val / 1000).toFixed(0)}k` : `${val}`
                                        }
                                    />
                                    <Tooltip
                                        formatter={(value: any) => [
                                            chartMetric === 'revenue' ? formatCurrency(Number(value)) : `${value} orders`,
                                            chartMetric === 'revenue' ? 'Total Revenue' : 'Total Orders',
                                        ]}
                                        contentStyle={{
                                            backgroundColor: '#FFFFFF',
                                            borderRadius: '8px',
                                            borderColor: '#E2E8F0',
                                            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                        }}
                                    />
                                    <Bar
                                        dataKey={chartMetric}
                                        radius={[6, 6, 0, 0]}
                                        barSize={50}
                                    >
                                        {paymentModeChartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={entry.fill} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Donut Chart: Payment Share */}
                <div className="bg-white rounded-xl border border-slate-100 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                    <div className="border-b border-slate-100 pb-3 mb-4">
                        <div className="flex items-center gap-2">
                            <PieChartIcon size={18} className="text-emerald-600" />
                            <h3 className="text-[14px] font-bold text-slate-800">Payment Distribution</h3>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">Order share by payment mode</p>
                    </div>

                    <div className="h-[200px] w-full relative">
                        {pieChartData.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400 font-medium">
                                No payment distribution data
                            </div>
                        ) : (
                            <>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={pieChartData}
                                            cx="50%"
                                            cy="50%"
                                            innerRadius={58}
                                            outerRadius={82}
                                            paddingAngle={4}
                                            dataKey="value"
                                        >
                                            {pieChartData.map((entry, idx) => (
                                                <Cell key={`pie-cell-${idx}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip
                                            formatter={(val: any, name: any, item: any) => [
                                                `${val} orders (${formatCurrency(item.payload.revenue)})`,
                                                name,
                                            ]}
                                            contentStyle={{
                                                backgroundColor: '#FFFFFF',
                                                borderRadius: '8px',
                                                borderColor: '#E2E8F0',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                            }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                    <span className="text-lg font-extrabold text-slate-800 tabular-nums">
                                        {totalModeOrders.toLocaleString('en-IN')}
                                    </span>
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        Orders
                                    </span>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Donut Legend with Revenue & Share Bar */}
                    <div className="space-y-2.5 pt-3 border-t border-slate-100">
                        {pieChartData.map((item, idx) => (
                            <div key={idx} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2">
                                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                                        <span className="font-semibold text-slate-700">{item.name}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="font-bold text-slate-800">{item.value.toLocaleString('en-IN')}</span>
                                        <span className="text-[10px] text-slate-400 ml-1">({item.share.toFixed(1)}%)</span>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-300"
                                            style={{ width: `${Math.max(item.share, 2)}%`, backgroundColor: item.color }}
                                        />
                                    </div>
                                    <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                        {formatCurrency(item.revenue)}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Recent Orders Section */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50/50">
                    <div>
                        <div className="flex items-center gap-2">
                            <ShoppingBag className="text-emerald-600 shrink-0" size={18} />
                            <h3 className="text-[14px] font-bold text-slate-800">Recent Orders (Top 5)</h3>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            Overview of the 5 most recent customer orders
                        </p>
                    </div>
                </div>

                {loading ? (
                    <div className="p-12 text-center text-xs text-slate-400 font-medium">
                        <RefreshCw className="animate-spin mx-auto mb-2 text-emerald-600" size={20} />
                        Loading active orders...
                    </div>
                ) : orders.length === 0 ? (
                    <div className="p-12 flex flex-col items-center justify-center text-center">
                        <div className="w-12 h-12 bg-slate-50 rounded-full flex items-center justify-center text-slate-300 mb-2">
                            <ShoppingBag size={24} />
                        </div>
                        <p className="text-[13px] text-slate-600 font-bold">No active orders found</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">Active orders will appear here once placed by customers.</p>
                    </div>
                ) : (
                    <>
                        {/* Desktop & Tablet Table */}
                        <div className="hidden md:block overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-[#FBF7EC]">
                                    <tr className="text-[11px] font-bold uppercase tracking-wider text-[#8B6914] border-b border-[#E8E0D5]">
                                        <th className="px-5 py-3 border-r border-[#E8E0D5]/60 last:border-r-0">Order Number</th>
                                        <th className="px-5 py-3 border-r border-[#E8E0D5]/60 last:border-r-0">Customer Info</th>
                                        <th className="px-5 py-3 border-r border-[#E8E0D5]/60 last:border-r-0">Items Summary</th>
                                        <th className="px-5 py-3 text-center border-r border-[#E8E0D5]/60 last:border-r-0">Payment Mode</th>
                                        <th className="px-5 py-3 text-center border-r border-[#E8E0D5]/60 last:border-r-0">Order Status</th>
                                        <th className="px-5 py-3 text-center border-r border-[#E8E0D5]/60 last:border-r-0">Date</th>
                                        <th className="px-5 py-3 text-center">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-[12px]">
                                    {orders.slice(0, 5).map((order) => {
                                        const paymentMode =
                                            order.paymentDetails?.paymentMode ||
                                            order.paymentMode ||
                                            '';
                                        const modeUpper = paymentMode.toUpperCase();
                                        const modeBadgeClass = !paymentMode
                                            ? 'bg-slate-100 text-slate-500 border-slate-200'
                                            : modeUpper === 'WALLET'
                                              ? 'bg-violet-50 text-violet-700 border-violet-200'
                                              : modeUpper === 'COD'
                                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                                        return (
                                            <tr key={order.orderId} className="hover:bg-slate-50/70 transition-colors border-b border-slate-100 last:border-b-0">
                                                <td className="px-5 py-3.5 font-bold text-slate-800 border-r border-slate-100/80 last:border-r-0">
                                                    <div>
                                                        <span className="text-emerald-700">{order.orderNumber}</span>
                                                        <span className="block text-[10px] text-slate-400 font-medium">
                                                            ID: #{order.orderId}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5 border-r border-slate-100/80 last:border-r-0">
                                                    <div>
                                                        <span className="font-bold text-slate-700 block">{order.userName || 'Anonymous'}</span>
                                                        <span className="text-[11px] text-slate-500 block">{order.phoneNumber || '—'}</span>
                                                        {order.userEmail && (
                                                            <span className="text-[10px] text-slate-400 block truncate max-w-[170px]" title={order.userEmail}>
                                                                {order.userEmail}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5 min-w-[230px] max-w-[280px] border-r border-slate-100/80 last:border-r-0">
                                                    {order.items && order.items.length > 0 ? (
                                                        <div className="space-y-1.5">
                                                            {order.items.map((product, idx) => (
                                                                <div
                                                                    key={product.orderItemId || product.productId || idx}
                                                                    className="rounded-lg bg-slate-50 p-2 text-[11px]"
                                                                >
                                                                    <p className="font-bold text-slate-800">
                                                                        {product.productName || `Product #${product.productId}`}
                                                                    </p>
                                                                    {product.variant && (
                                                                        <p className="mt-0.5 text-slate-500">
                                                                            {product.variant}
                                                                        </p>
                                                                    )}
                                                                    <p className="mt-1 text-slate-600">
                                                                        Qty: {product.quantity} ·{' '}
                                                                        <b className="text-emerald-700 tabular-nums">
                                                                            Total Amount: {formatCurrency(order.pricingDetails?.totalAmount ?? order.totalAmount)}
                                                                        </b>
                                                                    </p>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">{order.totalItems} items</span>
                                                    )}
                                                </td>
                                                <td className="px-5 py-3.5 text-center border-r border-slate-100/80 last:border-r-0">
                                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${modeBadgeClass}`}>
                                                        {paymentMode || '—'}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-center border-r border-slate-100/80 last:border-r-0">
                                                    <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getStatusBadgeClass(order.orderStatus)}`}>
                                                        {order.orderStatus || order.paymentStatus}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-center text-slate-500 whitespace-nowrap text-[11px] border-r border-slate-100/80 last:border-r-0">
                                                    {formatDateStr(order.createdAt)}
                                                </td>
                                                <td className="px-5 py-3.5 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => openOrderDetails(order)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:text-emerald-700 hover:border-emerald-300 text-[11px] font-bold transition-all shadow-2xs cursor-pointer"
                                                    >
                                                        <Eye size={13} /> View
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile Cards View */}
                        <div className="block md:hidden divide-y divide-slate-100">
                            {orders.slice(0, 5).map((order) => (
                                <div key={order.orderId} className="p-4 space-y-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <span className="text-xs font-bold text-emerald-700 block">{order.orderNumber}</span>
                                            <span className="text-[10px] text-slate-400">Order ID: #{order.orderId}</span>
                                        </div>
                                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${getStatusBadgeClass(order.orderStatus)}`}>
                                            {order.orderStatus || order.paymentStatus}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg">
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Customer</span>
                                            <span className="font-semibold text-slate-800 block truncate">{order.userName || 'Anonymous'}</span>
                                            <span className="text-[11px] text-slate-500">{order.phoneNumber}</span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Amount</span>
                                            <span className="font-bold text-emerald-600 block">{formatCurrency(order.pricingDetails?.totalAmount ?? order.totalAmount)}</span>
                                            <span className="text-[10px] font-bold text-slate-500 uppercase">{order.paymentDetails?.paymentMode || order.paymentMode}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-1">
                                        <span className="text-[10px] text-slate-400">{formatDateStr(order.createdAt)}</span>
                                        <button
                                            type="button"
                                            onClick={() => openOrderDetails(order)}
                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-xs border border-emerald-200"
                                        >
                                            <Eye size={12} /> View Details
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>

            {/* Order Details Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={`Order Details — ${selectedOrder?.orderNumber}`}
                size="lg"
            >
                {selectedOrder && (
                    <div className="space-y-5">
                        {/* Status Bar */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                    Order Status
                                </span>
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold uppercase border ${getStatusBadgeClass(selectedOrder.orderStatus)}`}>
                                    {selectedOrder.orderStatus}
                                </span>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                    Payment Status
                                </span>
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-bold uppercase border ${getStatusBadgeClass(selectedOrder.paymentStatus)}`}>
                                    {selectedOrder.paymentStatus}
                                </span>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                    Payment Mode
                                </span>
                                <span className="text-xs font-bold text-slate-800 uppercase block">
                                    {selectedOrder.paymentMode}
                                </span>
                            </div>
                            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                                    Total Amount
                                </span>
                                <span className="text-sm font-bold text-emerald-600 block">
                                    {formatCurrency(selectedOrder.totalAmount)}
                                </span>
                            </div>
                        </div>

                        {/* Customer & Address Details */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="border border-slate-100 rounded-xl p-4 space-y-3 bg-white">
                                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <User size={14} className="text-emerald-600" /> Customer Information
                                </h4>
                                <div className="space-y-2 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-semibold">Name:</span>
                                        <span className="font-bold text-slate-700">{selectedOrder.userName || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-semibold">Phone:</span>
                                        <span className="font-bold text-slate-700">{selectedOrder.phoneNumber}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-semibold">Email:</span>
                                        <span className="font-bold text-slate-700 break-all">{selectedOrder.userEmail || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400 font-semibold">User ID:</span>
                                        <span className="font-bold text-slate-700">#{selectedOrder.userId}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="border border-slate-100 rounded-xl p-4 space-y-3 bg-white">
                                <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                    <MapPin size={14} className="text-emerald-600" /> Delivery Address
                                </h4>
                                <div className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                                    <p className="font-semibold text-slate-800">
                                        {[selectedOrder.flatNo, selectedOrder.address, selectedOrder.landMark, selectedOrder.state, selectedOrder.pinCode]
                                            .filter(Boolean)
                                            .join(', ') || 'Address not available'}
                                    </p>
                                    {(selectedOrder.latitude || selectedOrder.longitude) && (
                                        <p className="text-[10px] text-slate-400">
                                            Coordinates: Lat {selectedOrder.latitude || '—'} · Long {selectedOrder.longitude || '—'}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Order Items Table */}
                        <div className="space-y-2">
                            <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <Box size={14} className="text-emerald-600" /> Order Items ({selectedOrder.items?.length || 0})
                            </h4>
                            <div className="border border-slate-100 rounded-xl overflow-hidden">
                                <table className="w-full text-xs text-left">
                                    <thead className="bg-[#FBF7EC] text-[#8B6914] font-bold uppercase tracking-wider text-[10px]">
                                        <tr>
                                            <th className="px-4 py-2.5">Product</th>
                                            <th className="px-4 py-2.5 text-center">Qty</th>
                                            <th className="px-4 py-2.5 text-right">Price</th>
                                            <th className="px-4 py-2.5 text-right">Subtotal</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {selectedOrder.items?.map((item, idx) => (
                                            <tr key={idx} className="hover:bg-slate-50/50">
                                                <td className="px-4 py-2.5">
                                                    <p className="font-bold text-slate-800">{item.productName || `Product #${item.productId}`}</p>
                                                    <p className="text-[10px] text-slate-400">{item.variant || 'Standard'}</p>
                                                </td>
                                                <td className="px-4 py-2.5 text-center font-semibold text-slate-700">{item.quantity}</td>
                                                <td className="px-4 py-2.5 text-right text-slate-600">{formatCurrency(item.price)}</td>
                                                <td className="px-4 py-2.5 text-right font-bold text-slate-800">{formatCurrency(item.subtotal ?? (item.price * item.quantity))}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot className="bg-slate-50 font-bold">
                                        <tr>
                                            <td colSpan={3} className="px-4 py-2.5 text-slate-600 text-right">Total Payable Amount</td>
                                            <td className="px-4 py-2.5 text-right text-emerald-600 text-sm">{formatCurrency(selectedOrder.totalAmount)}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <div className="flex justify-end pt-2">
                            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>
                                Close Details
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default Dashboard;

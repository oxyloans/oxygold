import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronRight, LogOut, Menu, User } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Badge } from "../../campaign-admin/ui/badge";
import { Button } from "../../campaign-admin/ui/button";
import { Card } from "../../campaign-admin/ui/card";
import { logout } from "../../services/adminService";

interface HeaderProps {
  onMenuClick?: () => void;
  isSidebarOpen?: boolean;
}

const ROUTE_TITLES: Record<string, string> = {
  dashboard: "Dashboard Overview",
  "catalog-upload": "Catalog Upload",
  orders: "New Orders",
  "active-orders": "Active Orders",
  "assigned-orders": "Assigned Orders",
  "all-orders": "All Orders",
  coupons: "Coupons Management",
  helpdesk: "All User Queries",
  delivery: "Delivery Boy List",
  users: "Registered Users",
  "delivery-pricing": "Delivery Pricing",
  "metal-fees": "Metal Fees",
  "handling-fee": "Handling Fee",
  reviews: "Reviews & Ratings",
  "wallet-utr": "Wallet UTR Verification",
  products: "Products",
  settings: "Settings",
};

function readAdminProfile() {
  try {
    const raw = JSON.parse(localStorage.getItem("admin") ?? "null");
    return {
      email: raw?.email || raw?.data?.email || "Admin",
      role: raw?.role || "ADMIN",
    };
  } catch {
    return { email: "Admin", role: "ADMIN" };
  }
}

const Header: React.FC<HeaderProps> = ({ onMenuClick }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const profile = readAdminProfile();

  const segment =
    location.pathname.replace(/^\/admin\/?/, "").split("/")[0] || "dashboard";
  const pageTitle = ROUTE_TITLES[segment] ?? "Dashboard Overview";

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const handleLogout = async () => {
    setAccountOpen(false);
    try {
      await logout();
    } catch {
      // proceed with local sign-out
    } finally {
      localStorage.removeItem("admin");
      navigate("/admin/login", { replace: true });
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          variant="outline"
          size="icon"
          onClick={onMenuClick}
          className="shrink-0 border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={18} />
        </Button>

        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <Button
            variant="link"
            size="sm"
            onClick={() => navigate("/admin/dashboard")}
            className="h-auto truncate p-0 font-medium text-slate-500 hover:text-[#8B6914]"
          >
            Admin
          </Button>
          <ChevronRight size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate font-semibold text-slate-900">{pageTitle}</span>
        </nav>
      </div>

      <div ref={accountRef} className="relative shrink-0">
        <Button
          variant="ghost"
          onClick={() => setAccountOpen((prev) => !prev)}
          aria-expanded={accountOpen}
          aria-haspopup="menu"
          className="h-10 gap-2 border-0 bg-transparent px-2 text-slate-800 shadow-none hover:bg-transparent hover:text-[#8B6914]"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#8B6914] text-white">
            <User size={14} aria-hidden="true" />
          </span>
          <span className="hidden sm:inline">My Account</span>
          <ChevronDown
            size={15}
            className={`text-slate-500 transition-transform duration-200 ${
              accountOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </Button>

        {accountOpen && (
          <Card
            role="menu"
            className="absolute right-0 z-50 mt-2 w-64 border-slate-200 p-2 shadow-xl shadow-slate-900/10"
          >
            <div className="rounded-lg bg-slate-50 px-3 py-2.5">
              <p className="truncate text-xs font-semibold text-slate-900">
                {profile.email}
              </p>
              <Badge
                variant="warning"
                className="mt-1.5 border-[#D4AF37]/40 bg-[#FBF7EC] text-[10px] text-[#8B6914]"
              >
                {profile.role}
              </Badge>
            </div>
            <div className="my-1.5 border-t border-slate-100" />
            <Button
              variant="ghost"
              role="menuitem"
              onClick={() => void handleLogout()}
              className="w-full justify-start gap-2.5 px-3 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </Card>
        )}
      </div>
    </header>
  );
};

export default Header;

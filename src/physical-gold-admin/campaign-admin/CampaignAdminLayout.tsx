import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Gift,
  LayoutDashboard,
  List,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import Toast, { type ToastType } from '../../PhysicalGold/components/Toast';
import oxygoldLogoBk from '../../assets/oxygoldlogo-bk.webp';
import { ADMIN_SESSION_EXPIRED_EVENT } from '../services/adminService';
import {
  adminSession,
  CAMPAIGN_TOAST_EVENT,
  listCampaigns,
  signOutCampaignAdmin,
} from './campaignApi';
import { CampaignSection } from './CampaignSection';
import type { CampaignConfiguration } from './operations';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { Select } from './ui/input';
import {
  ADMIN_NAV_ITEMS,
  isAdminSectionSlug,
  type AdminSectionSlug,
} from './workflows';
import './campaignAdmin.css';

const SECTION_ICONS: Record<AdminSectionSlug, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  campaigns: List,
  create: PlusCircle,
  gifts: Gift,
  'lucky-draws': Sparkles,
  participants: Users,
  purchases: ShoppingBag,
  'prize-delivery': Package,
};

function resolveSectionFromPath(pathname: string): AdminSectionSlug {
  const segment = pathname.replace(/^\/campaign-admin\/?/, '').split('/')[0] ?? '';
  return isAdminSectionSlug(segment) ? segment : 'dashboard';
}

export default function CampaignAdminLayout() {
  const [session, setSession] = useState(() => adminSession());

  useEffect(() => {
    const syncSession = () => setSession(adminSession());
    window.addEventListener(ADMIN_SESSION_EXPIRED_EVENT, syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener(ADMIN_SESSION_EXPIRED_EVENT, syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  if (!session) {
    return <Navigate to="/admin/login" replace />;
  }

  return <CampaignAdminShell session={session} />;
}

function CampaignAdminShell({
  session,
}: {
  session: ReturnType<typeof adminSession>;
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const [section, setSection] = useState<AdminSectionSlug>(() =>
    resolveSectionFromPath(location.pathname),
  );
  const [campaigns, setCampaigns] = useState<CampaignConfiguration[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<number | undefined>();
  const [editingCampaignId, setEditingCampaignId] = useState<number | undefined>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [toastState, setToastState] = useState<{
    message: string;
    type: ToastType;
  } | null>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message: string; type: ToastType }>)
        .detail;
      if (detail?.message) {
        setToastState({ message: detail.message, type: detail.type || 'info' });
      }
    };
    window.addEventListener(CAMPAIGN_TOAST_EVENT, onToast);
    return () => window.removeEventListener(CAMPAIGN_TOAST_EVENT, onToast);
  }, []);

  useEffect(() => {
    const next = resolveSectionFromPath(location.pathname);
    setSection(next);
  }, [location.pathname]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setAccountOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    listCampaigns({ page: 0, size: 50 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const rows = res.content ?? [];
        setCampaigns(rows);
        if (rows.length > 0 && !selectedCampaignId) {
          setSelectedCampaignId(rows[0].id);
        }
      })
      .catch(() => {
        // handled inside sections
      });
    return () => controller.abort();
  }, []);

  function goToSection(next: AdminSectionSlug) {
    setSection(next);
    if (next !== 'campaigns') setEditingCampaignId(undefined);
    setDrawerOpen(false);
    const targetPath = `/campaign-admin/${next}`;
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  }

  function handleSelectCampaign(c: CampaignConfiguration) {
    setSelectedCampaignId(c.id);
    setCampaigns((prev) => {
      const exists = prev.some((x) => x.id === c.id);
      return exists ? prev.map((x) => (x.id === c.id ? c : x)) : [c, ...prev];
    });
  }

  async function handleLogout() {
    setAccountOpen(false);
    await signOutCampaignAdmin();
    navigate('/admin/login', { replace: true });
  }

  const activeSectionMeta =
    ADMIN_NAV_ITEMS.find((s) => s.slug === section) ?? ADMIN_NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#f8f7fc] text-[#231b37] font-['Inter',system-ui,sans-serif]">
      {toastState && (
        <Toast
          message={toastState.message}
          type={toastState.type}
          onClose={() => setToastState(null)}
        />
      )}
      {/* Mobile / Tablet Drawer Backdrop */}
      {drawerOpen && (
        <button
          type="button"
          aria-label="Close navigation overlay"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-[2px] transition-opacity lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-[#e4ddef] bg-white shadow-xl transition-transform duration-300 lg:z-40 lg:translate-x-0 lg:shadow-none ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header: centered logo, no border box, h-16 matching top header */}
        <div className="relative flex h-16 shrink-0 items-center justify-center border-b border-[#e4ddef] px-4">
          <img
            src={oxygoldLogoBk}
            alt="OxyGold AI"
            className="h-12 w-auto max-w-[200px] object-contain"
          />

          <Button
            variant="ghost"
            size="icon"
            className="absolute right-3 h-8 w-8 text-[#635a73] lg:hidden"
            aria-label="Close navigation"
            onClick={() => setDrawerOpen(false)}
          >
            <X size={18} />
          </Button>
        </div>

        {/* Navigation Links */}
        <nav
          className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
          aria-label="Campaign administration"
        >
          {ADMIN_NAV_ITEMS.map((item) => {
            const Icon = SECTION_ICONS[item.slug];
            const active = section === item.slug;
            return (
              <Button
                key={item.slug}
                variant={active ? 'default' : 'ghost'}
                onClick={() => goToSection(item.slug)}
                className={`w-full justify-start gap-3 h-10 px-3.5 text-[13.5px] ${
                  active
                    ? 'shadow-sm shadow-[#6339b4]/20'
                    : 'font-medium text-[#3a2b56]'
                }`}
              >
                <Icon
                  size={17}
                  aria-hidden="true"
                  className={
                    active ? 'text-white shrink-0' : 'text-[#635a73] shrink-0'
                  }
                />
                <span className="truncate">{item.label}</span>
              </Button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-[#e4ddef] p-3">
          <Button
            variant="ghost"
            onClick={() => void handleLogout()}
            className="w-full justify-start gap-3 h-10 px-3.5 text-[13.5px] font-medium text-[#b42318] hover:bg-[#fde8e8]/60 hover:text-[#b42318]"
          >
            <LogOut size={17} aria-hidden="true" className="shrink-0" />
            <span>Sign out</span>
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        {/* Top Header: ONLY Breadcrumb on left + My Account on right end */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#e4ddef] bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="outline"
              size="icon"
              className="shrink-0 lg:hidden"
              aria-label="Open navigation"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={18} />
            </Button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-sm min-w-0"
            >
              <Button
                variant="link"
                size="sm"
                onClick={() => goToSection('dashboard')}
                className="h-auto p-0 truncate font-medium text-[#635a73] hover:text-[#6339b4]"
              >
                Campaign Admin
              </Button>
              <ChevronRight
                size={15}
                className="shrink-0 text-[#635a73]/70"
                aria-hidden="true"
              />
              <span className="truncate font-semibold text-[#231b37]">
                {activeSectionMeta.label}
              </span>
              {section === 'campaigns' && editingCampaignId && (
                <>
                  <ChevronRight
                    size={15}
                    className="shrink-0 text-[#635a73]/70"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-[#6339b4]">
                    Edit
                  </span>
                </>
              )}
            </nav>
          </div>

          {/* Right Side End: My Account (no border, no background) */}
          <div ref={accountRef} className="relative shrink-0">
            <Button
              variant="ghost"
              onClick={() => setAccountOpen((prev) => !prev)}
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              className="h-10 gap-2 border-0 bg-transparent px-2 text-[#231b37] shadow-none hover:bg-transparent hover:text-[#6339b4]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#6339b4] text-white">
                <User size={14} aria-hidden="true" />
              </span>
              <span className="hidden sm:inline">My Account</span>
              <ChevronDown
                size={15}
                className={`text-[#635a73] transition-transform duration-200 ${
                  accountOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </Button>

            {accountOpen && (
              <Card
                role="menu"
                className="absolute right-0 mt-2 w-64 p-2 shadow-xl shadow-[#231b37]/10 z-50"
              >
                <div className="rounded-lg bg-[#faf8fd] px-3 py-2.5">
                  <p className="truncate text-xs font-semibold text-[#231b37]">
                    {session?.email || 'Campaign Admin'}
                  </p>
                  <Badge className="mt-1.5 text-[10px]">
                    {session?.role || 'CAMPAIGN'}
                  </Badge>
                </div>
                <div className="my-1.5 border-t border-[#ede8f5]" />
                <Button
                  variant="ghost"
                  role="menuitem"
                  onClick={() => void handleLogout()}
                  className="w-full justify-start gap-2.5 px-3 text-[#b42318] hover:bg-[#fde8e8]/60 hover:text-[#b42318]"
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign out</span>
                </Button>
              </Card>
            )}
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 px-3 py-4 sm:px-6 sm:py-6">
          <div className="ca-shell-tailwind mx-auto w-full max-w-[1360px] space-y-4">
            {section !== 'create' && section !== 'campaigns' && (
              <Card>
                <CardContent className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#6339b4]">
                      Active Campaign
                    </p>
                    <p className="text-xs text-[#635a73]">
                      Select a campaign to scope {activeSectionMeta.label.toLowerCase()} data.
                    </p>
                  </div>
                  <Select
                    aria-label="Active campaign"
                    value={selectedCampaignId ? String(selectedCampaignId) : ''}
                    onChange={(e) => {
                      const id = Number(e.target.value);
                      setSelectedCampaignId(
                        Number.isFinite(id) && id > 0 ? id : undefined,
                      );
                    }}
                    className="bg-[#faf8fd] font-medium sm:w-80"
                  >
                    <option value="">Select campaign…</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name} ({c.status})
                      </option>
                    ))}
                  </Select>
                </CardContent>
              </Card>
            )}

            <div className="ca-shell ca-tailwind-host">
              <CampaignSection
                section={section}
                selectedCampaignId={selectedCampaignId}
                editingCampaignId={editingCampaignId}
                onSelectCampaign={handleSelectCampaign}
                onEditCampaign={(id) => {
                  setSelectedCampaignId(id);
                  setEditingCampaignId(id);
                }}
                onCloseEdit={() => setEditingCampaignId(undefined)}
                onNavigate={goToSection}
              />
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

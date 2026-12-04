import React from 'react';
import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Shield,
  X,
} from 'lucide-react';
import { getRoleMeta, getSidebarNavForRole } from '../utils/roleConfig';

function SidebarContent({
  collapsed,
  onToggleCollapse,
  activeAlertsCount,
  user,
  onLogout,
  onNavClick,
  isMobile = false,
  onCloseMobile,
}) {
  const navItems = getSidebarNavForRole(user?.role);
  const roleMeta = getRoleMeta(user?.role);

  return (
    <div className="h-full flex flex-col bg-[#0F172A] text-[#F8FAFC] border-r border-[#1E293B] select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#1E293B] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#2563EB] to-[#0891B2] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Shield className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-wide text-white leading-none">
                SMART MINE
              </div>
              <div className="text-[11px] text-[#38BDF8] font-medium mt-1 truncate">{roleMeta.badge}</div>
            </div>
          )}
        </div>

        {isMobile ? (
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#94A3B8] hover:text-white transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#94A3B8] hover:text-white transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={onNavClick}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              `group relative flex items-center ${
                collapsed ? 'justify-center px-2' : 'justify-between px-3'
              } py-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-[#94A3B8] hover:text-white hover:bg-[#1E293B]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-white' : 'text-[#94A3B8] group-hover:text-[#38BDF8]'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{label}</span>}
                </div>

                {to === '/alerts' && activeAlertsCount > 0 && (
                  <span
                    className={`${
                      collapsed ? 'absolute -top-0.5 -right-0.5 px-1 text-[10px]' : 'px-2 py-0.5 text-[11px]'
                    } rounded-full bg-[#DC2626] text-white font-mono font-semibold`}
                  >
                    {activeAlertsCount}
                  </span>
                )}

                {collapsed && (
                  <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-[#334155] text-xs font-medium text-white whitespace-nowrap shadow-lg z-50">
                    {label}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Bottom Profile & Sign Out */}
      <div className="p-3.5 border-t border-[#1E293B] bg-[#0B1120] shrink-0">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-[#1E293B] border border-[#334155] text-[#38BDF8] flex items-center justify-center text-xs font-semibold shrink-0">
                {(user?.name || 'OP').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-medium text-[#F8FAFC] truncate">{user?.name || 'Operator'}</div>
                <div className="text-[11px] text-[#94A3B8] truncate mt-0.5">{user?.role || 'Mine Supervisor'}</div>
              </div>
            </div>
            <button
              onClick={onLogout}
              title="Sign Out"
              className="p-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#94A3B8] hover:text-white transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={onLogout}
            title={`Sign Out (${user?.name || 'Operator'})`}
            className="w-full p-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  activeAlertsCount,
  user,
  onLogout,
}) {
  return (
    <>
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        <div className={`fixed top-0 bottom-0 left-0 z-30 transition-all duration-200 ${collapsed ? 'w-[74px]' : 'w-64'}`}>
          <SidebarContent
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            activeAlertsCount={activeAlertsCount}
            user={user}
            onLogout={onLogout}
          />
        </div>
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/50"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative z-10 w-64 h-full"
            >
              <SidebarContent
                collapsed={false}
                activeAlertsCount={activeAlertsCount}
                user={user}
                onLogout={onLogout}
                onNavClick={onCloseMobile}
                isMobile
                onCloseMobile={onCloseMobile}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

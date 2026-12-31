import React, { useMemo } from 'react';
import { NavLink } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Shield,
  X,
} from 'lucide-react';
import { getRoleMeta, getSidebarNavForUser } from '../utils/roleConfig';
import { dockHover, SPRING, tapScale } from '../utils/motion';

function getNavGroup(to) {
  if (['/analytics', '/history', '/reports'].includes(to)) return 'Intelligence & Audits';
  if (['/hardware', '/users', '/roles', '/audit-logs', '/settings'].includes(to)) return 'Governance & System';
  return 'Mine Operations';
}

function SidebarContent({
  collapsed,
  onToggleCollapse,
  activeAlertsCount,
  criticalAlertsCount = 0,
  user,
  onLogout,
  onNavClick,
  isMobile = false,
  onCloseMobile,
}) {
  const navItems = getSidebarNavForUser(user);
  const roleMeta = getRoleMeta(user);

  const groupedNav = useMemo(() => {
    const groups = [];
    const seen = new Map();
    for (const item of navItems) {
      const groupName = getNavGroup(item.to);
      if (!seen.has(groupName)) {
        const entry = { name: groupName, items: [] };
        seen.set(groupName, entry);
        groups.push(entry);
      }
      seen.get(groupName).items.push(item);
    }
    return groups;
  }, [navItems]);

  return (
    <div className="h-full flex flex-col bg-[#111111] text-[#FAFAFA] border-r border-[#27272A] select-none">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#27272A] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <motion.div
            whileHover={{ scale: 1.08, rotate: -4 }}
            whileTap={tapScale}
            transition={SPRING.dock}
            className="h-9 w-9 rounded-lg bg-white text-[#09090B] flex items-center justify-center shrink-0 shadow-sm"
          >
            <Shield className="h-5 w-5" />
          </motion.div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-wide text-white leading-none">
                SMART MINE
              </div>
              <div className="text-[11px] text-[#A1A1AA] font-mono mt-1 truncate">{roleMeta.badge}</div>
            </div>
          )}
        </div>

        {isMobile ? (
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-[#A1A1AA] hover:text-white transition-colors"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={onToggleCollapse}
            className="p-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-[#A1A1AA] hover:text-white transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Sectioned Permission-Driven Navigation List */}
      <nav className="flex-1 overflow-y-auto dark-scroll px-3 py-4 space-y-4">
        {groupedNav.map((group, idx) => (
          <div key={group.name} className="space-y-1">
            {!collapsed ? (
              <div className="px-3 pb-1 text-[10px] font-mono font-semibold uppercase tracking-widest text-[#52525B]">
                {group.name}
              </div>
            ) : (
              idx > 0 && <div className="mx-2 my-2 border-t border-[#27272A]" />
            )}

            {group.items.map(({ to, label, icon: Icon, end }, itemIdx) => (
              <motion.div
                key={to}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min((idx * 4 + itemIdx) * 0.015, 0.25), duration: 0.22 }}
              >
              <NavLink
                to={to}
                end={end}
                onClick={onNavClick}
                title={collapsed ? label : undefined}
                className={({ isActive }) =>
                  `group relative flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-3'
                  } py-2 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                    isActive
                      ? 'text-[#09090B] font-semibold'
                      : 'text-[#A1A1AA] hover:text-white hover:bg-[#18181B]'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId={isMobile ? 'sidebarActivePillMobile' : 'sidebarActivePill'}
                        transition={SPRING.snappy}
                        className="absolute inset-0 rounded-lg bg-white shadow-sm"
                        aria-hidden="true"
                      />
                    )}
                    <motion.div
                      whileHover={collapsed ? dockHover : { x: 2, transition: SPRING.dock }}
                      whileTap={tapScale}
                      className="relative z-10 flex items-center gap-3 min-w-0 w-full"
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                          isActive ? 'text-[#09090B]' : 'text-[#71717A] group-hover:text-white'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </motion.div>

                    {to === '/alerts' && activeAlertsCount > 0 && (
                      <span
                        className={`relative z-10 ${
                          collapsed ? 'absolute -top-0.5 -right-0.5 px-1 text-[10px]' : 'px-2 py-0.5 text-[11px]'
                        } rounded-full ${
                          criticalAlertsCount > 0 ? 'bg-[#DC2626] sm-pulse-safe' : 'bg-[#D97706]'
                        } text-white font-mono font-semibold`}
                      >
                        {activeAlertsCount}
                      </span>
                    )}

                    {to === '/digital-twin' && !collapsed && (
                      <span className="relative z-10 flex items-center gap-1 text-[10px] font-mono opacity-80">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isActive ? 'bg-[#16A34A]' : 'bg-[#22C55E] sm-pulse-safe'
                          }`}
                        />
                        3D
                      </span>
                    )}

                    {collapsed && (
                      <span className="pointer-events-none opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#09090B] border border-[#27272A] text-xs font-medium text-white whitespace-nowrap shadow-xl z-50">
                        {label}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
              </motion.div>
            ))}
          </div>
        ))}
      </nav>

      {/* Bottom Profile & Sign Out */}
      <div className="p-3.5 border-t border-[#27272A] bg-[#050507] shrink-0">
        {!collapsed ? (
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-[#18181B] border border-[#27272A] text-white flex items-center justify-center text-xs font-mono font-semibold shrink-0">
                {(user?.name || 'OP').slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-xs font-semibold text-white truncate">{user?.name || 'Operator'}</div>
                <div className="text-[11px] font-mono text-[#A1A1AA] truncate mt-0.5">{user?.role || 'Operator'}</div>
              </div>
            </div>
            <button
              onClick={onLogout}
              title="Sign Out"
              className="p-2 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-[#A1A1AA] hover:text-white transition-colors shrink-0"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={onLogout}
            title={`Sign Out (${user?.name || 'Operator'})`}
            className="w-full p-2 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors"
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
  criticalAlertsCount = 0,
  user,
  onLogout,
}) {
  return (
    <>
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 74 : 256 }}
        transition={SPRING.mac}
        className="no-print hidden lg:block shrink-0"
      >
        <motion.div
          initial={false}
          animate={{ width: collapsed ? 74 : 256 }}
          transition={SPRING.mac}
          className="fixed top-0 bottom-0 left-0 z-30"
        >
          <SidebarContent
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            activeAlertsCount={activeAlertsCount}
            criticalAlertsCount={criticalAlertsCount}
            user={user}
            onLogout={onLogout}
          />
        </motion.div>
      </motion.aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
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
                criticalAlertsCount={criticalAlertsCount}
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

import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  LogOut,
  Search,
  Clock,
  CalendarDays,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  User,
  FileText,
  Headphones,
  Download,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import bizdriveLogo from '../assets/BIZDRIVE-LOGO.png';
import AdminComponentDownload from '../components/AdminComponentDownload';
import DailyAttendance from './Admin/DailyAttendance';
import SalespersonActivity from './Admin/SalespersonActivity';
import ChiefAdminLeadsDashboard from './Admin/ChiefAdminLeadsDashboard';
import DssrTab from './Admin/DssrTab';
import InsideSalesDashboard from './Admin/InsideSalesDashboard';
import UserActivityReportDialog from './Admin/UserActivityReportDialog';
import { deleteUserById, getAllUsers } from '../api/apiFunctions/Login/Login_api_function';

const USER_ROLE_LABELS = {
  salesmanager: 'Sales Manager',
  insidesales: 'Inside Sales',
};

const getSupportedRoles = (user) => {
  const roleValue = user.role
    ?? user.roleName
    ?? user.role_name
    ?? user.roleType
    ?? user.role_type
    ?? user.userRole
    ?? user.user_role
    ?? user.userType
    ?? user.user_type
    ?? user.designation
    ?? user.organizationDetails?.role
    ?? user.organizationDetails?.roleName;

  const roles = Array.isArray(roleValue) ? roleValue : [roleValue];
  const roleKeys = roles.map((role) => {
    const name = role && typeof role === 'object'
      ? role.name ?? role.roleName ?? role.label ?? role.value
      : role;
    return String(name ?? '').toLowerCase().replace(/[\s_-]+/g, '');
  });
  return [...new Set(roleKeys.filter(role => Object.hasOwn(USER_ROLE_LABELS, role)))];
};

const navigationItems = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'dssr', label: 'DSSR Activity', icon: FileText },
  { id: 'inside-sales', label: 'Inside Sales', icon: Headphones },
  { id: 'attendance', label: 'Daily Attendance', icon: Clock },
  { id: 'sales-calendar', label: 'Activity', icon: CalendarDays },
  { id: 'approvals', label: 'Users', icon: Users },
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const contentRef = useRef(null);
  const [selectedTab, setSelectedTab] = useState(() => localStorage.getItem('adminActiveTab'));
  const activeTab = navigationItems.some(item => item.id === selectedTab) ? selectedTab : 'overview';

  const handleTabChange = (tab) => {
    setSelectedTab(tab);
    localStorage.setItem('adminActiveTab', tab);
  };

  const [userName, setUserName] = useState(() => {
    return localStorage.getItem('userName') || 'Admin User';
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [users, setUsers] = useState([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [usersError, setUsersError] = useState('');
  const [usersRefreshKey, setUsersRefreshKey] = useState(0);
  const [selectedRole, setSelectedRole] = useState('all');
  const [reportUser, setReportUser] = useState(null);

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // User details fetch
  useEffect(() => {
    const storedName = localStorage.getItem('userName');
    const userId = localStorage.getItem('userId');
    if ((!storedName || storedName === 'Admin User' || storedName === 'Sales Manager') && userId) {
      getAllUsers().then((res) => {
        const arr = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        const current = arr.find(u => String(u.id || u.userId) === String(userId));
        if (current) {
          const first = String(current.firstName || current.firstname || current.first_name || '').trim();
          const last = String(current.lastName || current.lastname || current.last_name || '').trim();
          const fullName = `${first} ${last}`.trim() || current.name || current.username || current.email || '';
          if (fullName) {
            localStorage.setItem('userName', fullName);
            setUserName(fullName);
          }
        }
      }).catch(err => console.error("Error loading admin user name:", err));
    }
  }, []);

  useEffect(() => {
    if (activeTab !== 'approvals') return undefined;

    let isMounted = true;
    Promise.resolve()
      .then(() => {
        if (!isMounted) return undefined;
        setIsLoadingUsers(true);
        setUsersError('');
        return getAllUsers();
      })
      .then((response) => {
        if (!response) return;
        const list = Array.isArray(response)
          ? response
          : Array.isArray(response?.users)
            ? response.users
            : Array.isArray(response?.data)
              ? response.data
              : Array.isArray(response?.data?.users)
                ? response.data.users
                : [];
        if (isMounted) {
          setUsers(list
            .map(user => ({ ...user, roleKeys: getSupportedRoles(user) }))
            .filter(user => user.roleKeys.length > 0));
        }
      })
      .catch((error) => {
        console.error('Error loading users:', error);
        if (isMounted) setUsersError('Unable to load users. Please try again.');
      })
      .finally(() => {
        if (isMounted) setIsLoadingUsers(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeTab, usersRefreshKey]);

  const handleDeleteUser = async (user) => {
    const userId = user.id ?? user.userId ?? user.user_id ?? user._id;
    if (userId == null) {
      setUsersError('This user has no ID and cannot be deleted.');
      return;
    }

    const firstName = user.firstName || user.firstname || user.first_name || '';
    const lastName = user.lastName || user.lastname || user.last_name || '';
    const displayName = `${firstName} ${lastName}`.trim() || user.name || user.username || user.email || `User ${userId}`;
    if (!window.confirm(`Delete ${displayName}? This action cannot be undone.`)) return;

    setDeletingUserId(String(userId));
    setUsersError('');
    try {
      await deleteUserById(userId);
      setUsers((currentUsers) => currentUsers.filter((item) => {
        const itemId = item.id ?? item.userId ?? item.user_id ?? item._id;
        return String(itemId) !== String(userId);
      }));
    } catch (error) {
      console.error('Error deleting user:', error);
      setUsersError(error?.response?.data?.message || 'Unable to delete this user. Please try again.');
    } finally {
      setDeletingUserId(null);
    }
  };

  const userSearch = searchQuery.trim().toLowerCase();
  const filteredUsers = users.filter((user) => {
    if (selectedRole !== 'all' && !user.roleKeys.includes(selectedRole)) return false;

    const searchableText = [
      user.firstName,
      user.firstname,
      user.first_name,
      user.lastName,
      user.lastname,
      user.last_name,
      user.name,
      user.username,
      user.email,
      user.emailAddress,
      user.email_address,
      ...user.roleKeys,
      ...user.roleKeys.map(role => USER_ROLE_LABELS[role]),
      user.id,
      user.userId,
      user.user_id,
    ].filter(Boolean).join(' ').toLowerCase();
    return searchableText.includes(userSearch);
  });

  const getTabTitle = (tab) => {
    switch (tab) {
      case 'overview':
        return 'Overview Pipeline';
      case 'dssr':
        return 'DSSR Activity Logs & Analytics';
      case 'inside-sales':
        return 'Inside Sales';
      case 'attendance':
        return 'Daily Attendance';
      case 'sales-calendar':
        return 'Activity';
      case 'approvals':
        return 'Users';
      default:
        return 'Admin Portal';
    }
  };

  return (
    <div className="flex h-screen bg-[#070b13] text-slate-100 font-sans overflow-hidden">

      {/* SIDEBAR FOR DESKTOP */}
      <aside className={`desktop-sidebar-nav hidden lg:flex flex-col ${isSidebarCollapsed ? 'w-20' : 'w-64'} bg-[#0c1220] border-r border-white/5 p-6 justify-between shrink-0 transition-all duration-300 ease-in-out`}>
        <div className="space-y-8">
          {/* Logo / Branding */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="h-10 w-10 shrink-0 flex items-center justify-center bg-white rounded-xl p-1 shadow-md">
                <img src={bizdriveLogo} alt="BizDrive CRM logo" className="h-full w-full object-contain" />
              </div>
              {!isSidebarCollapsed && (
                <div className="animate-fade">
                  <h1 className="font-bold text-base leading-tight bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">BizDrive CRM</h1>
                  <span className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">Admin Portal</span>
                </div>
              )}
            </div>

            {/* Desktop Collapse Trigger */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleTabChange(item.id)}
                  className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-4 py-3'} rounded-xl text-sm font-medium transition-all duration-300 ${isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/15'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  title={isSidebarCollapsed ? item.label : undefined}
                >
                  <Icon className={`h-5 w-5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  {!isSidebarCollapsed && <span className="animate-fade truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Card & Logout */}
        <div className="border-t border-white/5 pt-6 space-y-4">
          <div className={`flex items-center ${isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-2'}`}>
            <div className="h-10 w-10 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
              <User className="h-5 w-5 text-blue-400" />
            </div>
            {!isSidebarCollapsed && (
              <div className="overflow-hidden animate-fade">
                <p className="text-sm font-semibold text-slate-200 truncate">{userName}</p>
                <p className="text-xs text-slate-500 truncate">Administrator</p>
              </div>
            )}
          </div>
          <button
            onClick={() => {
              localStorage.clear();
              navigate('/login');
            }}
            className={`w-full flex items-center justify-center ${isSidebarCollapsed ? 'px-0' : 'gap-2 px-4'} py-2.5 rounded-xl border border-white/5 hover:border-red-500/20 text-xs font-semibold text-slate-400 hover:text-red-400 hover:bg-red-500/5 transition-all duration-300`}
            title={isSidebarCollapsed ? "Sign Out" : undefined}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isSidebarCollapsed && <span className="animate-fade">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* MOBILE BACKDROP */}
      {isMobileMenuOpen && (
        <div
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden animate-fade"
        />
      )}

      {/* MOBILE SIDEBAR DRAWER */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0c1220] border-r border-white/5 p-6 flex flex-col justify-between lg:hidden transform transition-transform duration-300 ease-in-out ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
      >
        <div className="space-y-8">
          {/* Logo / Branding / Close */}
          <div className="flex items-center justify-between px-2">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 shrink-0 flex items-center justify-center bg-white rounded-xl p-1 shadow-md">
                <img src={bizdriveLogo} alt="BizDrive CRM logo" className="h-full w-full object-contain" />
              </div>
              <div>
                <h1 className="font-bold text-base leading-tight bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">BizDrive CRM</h1>
                <span className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">Admin Portal</span>
              </div>
            </div>
            <button
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    handleTabChange(item.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-300 ${isActive
                      ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/15'
                      : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                >
                  <Icon className={`h-5 w-5 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Card & Logout */}
        <div className="border-t border-white/5 pt-6 space-y-4">
          <div className="flex items-center gap-3 px-2">
            <div className="h-10 w-10 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center">
              <User className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-200 truncate">{userName}</p>
              <p className="text-xs text-slate-500 truncate">Administrator</p>
            </div>
          </div>
          <button
            onClick={() => {
              localStorage.clear();
              navigate('/login');
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-white/5 hover:border-red-500/20 text-xs font-semibold text-slate-400 hover:text-red-400 hover:bg-red-500/5 transition-all duration-300"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* MAIN CONTAINER */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">

        {/* TOP HEADER */}
        <header className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6 bg-[#070b13]/80 backdrop-blur-md border-b border-white/5 shrink-0 z-10 has-[[data-download-overlay]]:z-30">
          <div className="flex min-w-0 items-center gap-3">
            <Menu
              onClick={() => setIsMobileMenuOpen(true)}
              className="h-5 w-5 text-slate-400 lg:hidden cursor-pointer hover:text-white transition"
            />
            <h2 className="truncate text-lg font-bold text-slate-100 capitalize">
              {getTabTitle(activeTab)}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Search Input Bar */}
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder={activeTab === 'approvals' ? 'Search users...' : 'Search managers, reports...'}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-4 py-1.5 w-40 lg:w-56 xl:w-64 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500/50 transition-colors text-slate-200 placeholder-slate-500"
              />
            </div>

            {/* Live Clock */}
            <AdminComponentDownload key={activeTab} contentRef={contentRef} />

            <div className="whitespace-nowrap text-xs text-slate-400 bg-slate-900/40 border border-white/5 px-3 py-1.5 rounded-lg font-mono">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
          </div>
        </header>

        {/* CONTAINER CONTENT */}
        <div ref={contentRef} className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">

          {activeTab === 'dssr' && <DssrTab />}

          {activeTab === 'inside-sales' && <InsideSalesDashboard />}

          {activeTab === 'attendance' && <DailyAttendance />}

          {activeTab === 'sales-calendar' && <SalespersonActivity />}

          {activeTab === 'overview' && <ChiefAdminLeadsDashboard />}

          {activeTab === 'approvals' && (
            <section className="space-y-5 animate-fade">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-slate-100">Users</h2>
                  <p className="mt-1 text-sm text-slate-400">Manage registered accounts and filter by role.</p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    aria-label="Filter users by role"
                    value={selectedRole}
                    onChange={(event) => setSelectedRole(event.target.value)}
                    className="rounded-lg border border-white/10 bg-[#0c1220] px-3 py-2 text-sm text-slate-200 focus:outline-none focus:border-blue-500/50"
                  >
                    <option value="all">All</option>
                    <option value="salesmanager">Sales Managers</option>
                    <option value="insidesales">Inside Sales</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setUsersRefreshKey((key) => key + 1)}
                    disabled={isLoadingUsers || deletingUserId !== null}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0c1220] px-3 py-2 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoadingUsers ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {usersError && (
                <div role="alert" className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {usersError}
                </div>
              )}

              <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0c1220]">
                <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                  <span className="text-sm font-medium text-slate-200">Registered users</span>
                  <span className="text-xs text-slate-400">{filteredUsers.length} of {users.length}</span>
                </div>
                {isLoadingUsers ? (
                  <div className="px-4 py-12 text-center text-sm text-slate-400">Loading users...</div>
                ) : filteredUsers.length === 0 ? (
                  <div className="px-4 py-12 text-center text-sm text-slate-400">
                    {usersError ? 'User list is unavailable.' : userSearch || selectedRole !== 'all' ? 'No matching users.' : 'No users found.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-sm">
                      <thead className="bg-white/[0.03] text-xs uppercase text-slate-400">
                        <tr>
                          <th className="px-4 py-3 font-medium">Name</th>
                          <th className="px-4 py-3 font-medium">Email</th>
                          <th className="px-4 py-3 font-medium">Role</th>
                          <th className="px-4 py-3 text-right font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {filteredUsers.map((user, index) => {
                          const userId = user.id ?? user.userId ?? user.user_id ?? user._id;
                          const firstName = user.firstName || user.firstname || user.first_name || '';
                          const lastName = user.lastName || user.lastname || user.last_name || '';
                          const name = `${firstName} ${lastName}`.trim() || user.name || user.username || 'Unnamed user';
                          const email = user.email || user.emailAddress || user.email_address || '—';
                          const role = user.roleKeys.map(key => USER_ROLE_LABELS[key]).join(', ');
                          const rowKey = userId ?? user.email ?? `${name}-${index}`;

                          return (
                            <tr key={rowKey} className="text-slate-300 hover:bg-white/[0.02]">
                              <td className="px-4 py-3 font-medium text-slate-100">{name}</td>
                              <td className="px-4 py-3">{email}</td>
                              <td className="px-4 py-3">{role}</td>
                              <td className="px-4 py-3">
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setReportUser({ id: userId, name, email: email === '—' ? '' : email, role })}
                                    disabled={userId == null}
                                    aria-label={`Download report for ${name}`}
                                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-sky-500/25 px-2.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <Download className="h-4 w-4" aria-hidden="true" />
                                    <span className="hidden sm:inline">Report</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(user)}
                                    disabled={userId == null || deletingUserId !== null}
                                    aria-label={`Delete ${name}`}
                                    title="Delete user"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-500/20 text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <Trash2 className={`h-4 w-4 ${deletingUserId === String(userId) ? 'animate-pulse' : ''}`} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
        {activeTab === 'approvals' && reportUser && (
          <UserActivityReportDialog user={reportUser} onClose={() => setReportUser(null)} />
        )}
      </main>
    </div>
  );
}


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
import { deleteUserById, getAllUsers, getAllLeads } from '../api/apiFunctions/Login/Login_api_function';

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

const extractAdminList = (response, key) => {
  const candidates = [
    response,
    key && response?.[key],
    response?.data,
    key && response?.data?.[key],
    response?.data?.data,
    response?.data?.content,
    response?.content,
  ];
  return candidates.find(Array.isArray) || [];
};

const toSearchText = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');

const getUserDisplayName = (user) => {
  const firstName = toSearchText(user?.firstName || user?.firstname || user?.first_name);
  const lastName = toSearchText(user?.lastName || user?.lastname || user?.last_name);
  return `${firstName} ${lastName}`.trim() || toSearchText(user?.name || user?.username) || 'Unnamed user';
};

const getLeadCompanyName = (lead) =>
  [
    lead?.companyName,
    typeof lead?.company === 'object' ? lead?.company?.companyName || lead?.company?.name : lead?.company,
    lead?.accountName,
    lead?.customerName,
    lead?.clientName,
  ]
    .map(toSearchText)
    .find((value) => value.trim())?.trim() || 'Unnamed Lead';

const getLeadContactName = (lead) =>
  [lead?.contactName, lead?.contactPersonName, lead?.contactPerson, lead?.name]
    .map(toSearchText)
    .find((value) => value.trim())?.trim() || '';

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
    if (tab !== 'sales-calendar') {
      setActivityTargetUser(null);
    }
  };

  const [userName, setUserName] = useState(() => {
    return localStorage.getItem('userName') || 'Admin User';
  });

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [globalLeads, setGlobalLeads] = useState([]);
  const [hasLoadedSearchData, setHasLoadedSearchData] = useState(false);
  const [isLoadingSearchData, setIsLoadingSearchData] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const mobileSearchInputRef = useRef(null);
  const searchFetchInFlightRef = useRef(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [users, setUsers] = useState([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [usersError, setUsersError] = useState('');
  const [usersRefreshKey, setUsersRefreshKey] = useState(0);
  const [selectedRole, setSelectedRole] = useState('all');
  const [reportUser, setReportUser] = useState(null);
  const [activityTargetUser, setActivityTargetUser] = useState(null);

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

  const loadGlobalSearchData = async (forceUsers = false) => {
    if (searchFetchInFlightRef.current) return;
    if (hasLoadedSearchData && !forceUsers) return;
    searchFetchInFlightRef.current = true;
    setIsLoadingSearchData(true);
    setSearchError('');
    try {
      const [usersResult, leadsResult] = await Promise.allSettled([
        users.length === 0 || forceUsers ? getAllUsers() : Promise.resolve(null),
        !hasLoadedSearchData ? getAllLeads() : Promise.resolve(null),
      ]);
      if (usersResult.status === 'fulfilled' && usersResult.value != null) {
        const list = extractAdminList(usersResult.value, 'users');
        setUsers(list
          .map(user => ({ ...user, roleKeys: getSupportedRoles(user) }))
          .filter(user => user.roleKeys.length > 0));
      }
      if (leadsResult.status === 'fulfilled' && leadsResult.value != null) {
        setGlobalLeads(extractAdminList(leadsResult.value, 'leads'));
      }
      if (usersResult.status === 'rejected' && leadsResult.status === 'rejected') {
        setSearchError('Unable to load search results right now.');
      }
      setHasLoadedSearchData(true);
    } finally {
      searchFetchInFlightRef.current = false;
      setIsLoadingSearchData(false);
    }
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setIsSearchOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsSearchOpen(false);
        setIsMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isMobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [isMobileSearchOpen]);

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
        const list = extractAdminList(response, 'users');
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

  const openGlobalSearch = () => {
    setIsSearchOpen(true);
    loadGlobalSearchData(false);
  };

  const closeGlobalSearch = () => {
    setIsSearchOpen(false);
    setIsMobileSearchOpen(false);
  };

  const globalPageMatches = navigationItems.filter((item) => {
    if (!userSearch) return true;
    return [item.label, getTabTitle(item.id), item.id].join(' ').toLowerCase().includes(userSearch);
  });

  const globalUserMatches = userSearch
    ? users.filter((user) => [
      getUserDisplayName(user),
      user.email || user.emailAddress || user.email_address || '',
      ...user.roleKeys.map(role => USER_ROLE_LABELS[role]),
    ].join(' ').toLowerCase().includes(userSearch)).slice(0, 8)
    : [];

  const globalLeadMatches = userSearch
    ? globalLeads.filter((lead) => [
      getLeadCompanyName(lead),
      getLeadContactName(lead),
      toSearchText(lead?.salesManagerName || lead?.ownerName || lead?.assignedToName),
      toSearchText(lead?.stage || lead?.status),
      toSearchText(lead?.city),
    ].join(' ').toLowerCase().includes(userSearch)).slice(0, 8)
    : [];

  const hasGlobalResults = globalPageMatches.length > 0 || globalUserMatches.length > 0 || globalLeadMatches.length > 0;

  const openUserActivityCalendar = (user) => {
    const userId = user.id ?? user.userId ?? user.user_id ?? user._id;
    if (userId == null) return;
    setActivityTargetUser({ ...user, id: userId });
    handleTabChange('sales-calendar');
  };

  const selectGlobalUser = (user) => {
    const name = getUserDisplayName(user);
    setSearchQuery(name);
    handleTabChange('approvals');
    closeGlobalSearch();
  };

  const openGlobalUserReport = (user) => {
    const userId = user.id ?? user.userId ?? user.user_id ?? user._id;
    if (userId == null) return;
    const name = getUserDisplayName(user);
    const email = user.email || user.emailAddress || user.email_address || '';
    const role = user.roleKeys.map(key => USER_ROLE_LABELS[key]).join(', ');
    setReportUser({ id: userId, name, email, role });
    closeGlobalSearch();
  };

  const handleGlobalSearchKeyDown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (!userSearch) {
      openGlobalSearch();
      return;
    }
    if (globalUserMatches.length > 0) {
      selectGlobalUser(globalUserMatches[0]);
    } else if (globalPageMatches.length > 0) {
      handleTabChange(globalPageMatches[0].id);
      closeGlobalSearch();
    } else if (globalLeadMatches.length > 0) {
      handleTabChange('overview');
      closeGlobalSearch();
    }
  };

  const renderGlobalSearchResults = () => (
    <div className="max-h-96 overflow-y-auto divide-y divide-white/5 text-xs">
      {isLoadingSearchData && !hasLoadedSearchData && (
        <div className="px-4 py-4 text-center text-slate-400">Loading search index...</div>
      )}
      {searchError && (
        <div className="px-4 py-3 text-rose-300">{searchError}</div>
      )}
      {globalPageMatches.length > 0 && (
        <div className="p-2">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {userSearch ? 'Pages' : 'Quick Navigate'}
          </div>
          {globalPageMatches.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  handleTabChange(item.id);
                  closeGlobalSearch();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-slate-800/80 transition-colors"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 text-blue-400 shrink-0" />
                  <span className="truncate font-medium">{item.label}</span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              </button>
            );
          })}
        </div>
      )}
      {globalUserMatches.length > 0 && (
        <div className="p-2">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Managers &amp; Users
          </div>
          {globalUserMatches.map((user, idx) => {
            const userId = user.id ?? user.userId ?? user.user_id ?? user._id;
            const name = getUserDisplayName(user);
            const email = user.email || user.emailAddress || user.email_address || '';
            const role = user.roleKeys.map(key => USER_ROLE_LABELS[key]).join(', ');
            return (
              <div
                key={userId ?? `${name}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 hover:bg-slate-800/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => selectGlobalUser(user)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <User className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-slate-100">{name}</span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {[role, email].filter(Boolean).join(' • ')}
                    </span>
                  </span>
                </button>
                {userId != null && (
                  <button
                    type="button"
                    onClick={() => openGlobalUserReport(user)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-md border border-sky-500/25 px-2 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/15"
                  >
                    <Download className="h-3 w-3" />
                    Report
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      {globalLeadMatches.length > 0 && (
        <div className="p-2">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Leads &amp; Companies
          </div>
          {globalLeadMatches.map((lead, idx) => {
            const company = getLeadCompanyName(lead);
            const contact = getLeadContactName(lead);
            const stage = String(lead?.stage || lead?.status || '').replace(/_/g, ' ');
            return (
              <button
                key={lead?.id ?? `${company}-${idx}`}
                type="button"
                onClick={() => {
                  handleTabChange('overview');
                  closeGlobalSearch();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-slate-800/80 transition-colors"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-slate-100">{company}</span>
                  <span className="block truncate text-[11px] text-slate-400">
                    {[contact, stage].filter(Boolean).join(' • ') || 'Lead record'}
                  </span>
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              </button>
            );
          })}
        </div>
      )}
      {userSearch && !hasGlobalResults && !isLoadingSearchData && (
        <div className="px-4 py-6 text-center text-slate-400">
          No matching pages, managers, or leads found.
        </div>
      )}
    </div>
  );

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
        <header className={`flex items-center justify-between gap-3 px-4 py-4 sm:px-6 bg-[#070b13]/80 backdrop-blur-md border-b border-white/5 shrink-0 has-[[data-download-overlay]]:z-30 ${isSearchOpen ? 'z-40' : 'z-10'}`}>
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
            {/* Mobile Search Button */}
            <button
              type="button"
              onClick={() => {
                setIsMobileSearchOpen(true);
                loadGlobalSearchData(false);
              }}
              aria-label="Open global search"
              className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900/60 border border-white/10 text-slate-300 hover:text-white hover:border-blue-500/40 transition-colors"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Search Input Bar */}
            <div ref={searchContainerRef} className="relative hidden md:block">
              <button
                type="button"
                onClick={() => {
                  searchInputRef.current?.focus();
                  openGlobalSearch();
                }}
                aria-label="Search managers, reports, and pages"
                className="absolute left-2.5 top-2 text-slate-400 hover:text-white transition-colors"
              >
                <Search className="h-4 w-4" />
              </button>
              <input
                ref={searchInputRef}
                type="text"
                placeholder={activeTab === 'approvals' ? 'Search users...' : 'Search managers, reports...'}
                value={searchQuery}
                onFocus={openGlobalSearch}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  openGlobalSearch();
                }}
                onKeyDown={handleGlobalSearchKeyDown}
                className="pl-9 pr-8 py-1.5 w-44 lg:w-60 xl:w-72 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500/50 transition-colors text-slate-200 placeholder-slate-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {isSearchOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 lg:w-96 rounded-xl border border-white/10 bg-[#0c1220] shadow-2xl overflow-hidden z-50">
                  {renderGlobalSearchResults()}
                </div>
              )}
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

          {activeTab === 'sales-calendar' && <SalespersonActivity initialSelectedUser={activityTargetUser} />}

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

                          const hasUserId = userId != null;

                          return (
                            <tr
                              key={rowKey}
                              onClick={hasUserId ? () => openUserActivityCalendar(user) : undefined}
                              title={hasUserId ? `Open ${name}'s activity calendar` : undefined}
                              className={`text-slate-300 transition-colors ${hasUserId ? 'cursor-pointer hover:bg-white/[0.04]' : 'hover:bg-white/[0.02]'}`}
                            >
                              <td className="px-4 py-3 font-medium text-slate-100">
                                {hasUserId ? (
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      openUserActivityCalendar(user);
                                    }}
                                    className="inline-flex items-center gap-2 text-left hover:text-blue-300 focus:outline-none focus-visible:underline transition-colors"
                                  >
                                    <span>{name}</span>
                                    <CalendarDays className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                  </button>
                                ) : (
                                  name
                                )}
                              </td>
                              <td className="px-4 py-3">{email}</td>
                              <td className="px-4 py-3">{role}</td>
                              <td className="px-4 py-3">
                                <div className="flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setReportUser({ id: userId, name, email: email === '—' ? '' : email, role });
                                    }}
                                    disabled={userId == null}
                                    aria-label={`Download report for ${name}`}
                                    className="inline-flex h-9 items-center gap-2 rounded-lg border border-sky-500/25 px-2.5 text-xs font-medium text-sky-200 transition hover:bg-sky-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <Download className="h-4 w-4" aria-hidden="true" />
                                    <span className="hidden sm:inline">Report</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      handleDeleteUser(user);
                                    }}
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
        {isMobileSearchOpen && (
          <div
            onClick={() => setIsMobileSearchOpen(false)}
            className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm p-4 md:hidden"
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="mx-auto max-w-lg rounded-2xl border border-white/10 bg-[#0c1220] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2.5">
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  ref={mobileSearchInputRef}
                  type="text"
                  placeholder="Search pages, managers, leads..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleGlobalSearchKeyDown}
                  className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMobileSearchOpen(false)}
                  aria-label="Close search"
                  className="rounded-lg border border-white/10 px-2 py-1 text-xs text-slate-300 hover:bg-white/5"
                >
                  Close
                </button>
              </div>
              {renderGlobalSearchResults()}
            </div>
          </div>
        )}
        {reportUser && (
          <UserActivityReportDialog user={reportUser} onClose={() => setReportUser(null)} />
        )}
      </main>
    </div>
  );
}


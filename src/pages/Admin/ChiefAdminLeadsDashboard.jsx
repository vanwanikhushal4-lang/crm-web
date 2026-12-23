import { useState, useEffect, useMemo, useRef } from 'react';
import { 
  ChevronLeft, 
  ChevronRight, 
  Calendar, 
  Search, 
  TrendingUp, 
  Briefcase, 
  User, 
  Flame, 
  Sun, 
  FileText, 
  AlertCircle,
  RefreshCw,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import { 
  getAllLeads, 
  getAllUsers, 
  getActiveOutsiders,
  getAllMomDetails,
  getAllCustomerDetails
} from '../../api/apiFunctions/Login/Login_api_function';
import { fetchSalesPersonList, fetchInsideSalesList } from '../../api/Admin/SalespersonApi';
import RunningNumber from '../../components/common/RunningNumber';
import { downloadReportPdf } from '../../utils/pdfTableExport';
import { downloadWorkbookXlsx } from '../../utils/xlsxExport';

const PIPELINE_TABS = {
  DASHBOARD: { label: 'Dashboard Summary', Icon: TrendingUp },
  HOT: { label: 'Hot Leads', Icon: Flame, badge: 'HOT DEAL', color: '#f43f5e', rgb: '244, 63, 94' },
  WARM: { label: 'Warm Leads', Icon: Sun, badge: 'WARM DEAL', color: '#fbbf24', rgb: '245, 158, 11' },
  NEXT_MONTH: { label: 'Closing Next Month', Icon: Calendar, color: '#38bdf8', rgb: '56, 189, 248' },
  WON: { label: 'Won Leads', Icon: CheckCircle2, badge: 'WON DEAL', color: '#10b981', rgb: '16, 185, 129' },
  LOST: { label: 'Lost Leads', Icon: XCircle, badge: 'LOST DEAL', color: '#ef4444', rgb: '239, 68, 68' },
};

// Safe list extraction helper to match nested database schemas
const extractList = (response) => {
  const candidates = [
    response?.data?.data,
    response?.data?.content,
    response?.data?.leads,
    response?.data?.users,
    response?.data?.result,
    response?.data,
    response,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
    if (candidate && typeof candidate === 'object') {
      const nested = Object.values(candidate).find(Array.isArray);
      if (nested) return nested;
    }
  }
  return [];
};

// Replaces non-numeric characters and parses the deal value as a float
export const parseDealValue = (value) => {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return value;
  const str = String(value).toLowerCase().replace(/,/g, '');
  const numbers = str.match(/\d+(\.\d+)?/g)?.map(Number) || [];
  if (!numbers.length) return 0;
  const avg = numbers.length > 1 ? (numbers[0] + numbers[1]) / 2 : numbers[0];
  if (str.includes('cr')) return avg * 10000000;
  if (str.includes('lakh') || str.includes('lac') || str.includes(' l')) return avg * 100000;
  if (avg < 1000) return avg * 10000000; // Assume Crores for small numbers
  return avg;
};

// Formats monetary values into Crores (Cr) or Lacs (L) for Indian currency display
export const formatValue = (val) => {
  if (val == null || val === '') return '₹0';
  const num = parseFloat(val);
  if (isNaN(num)) return '₹0';
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  } else if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L`;
  }
  return `₹${num.toLocaleString('en-IN')}`;
};

// Check priorities and status
export const isWonLead = (lead) => {
  const stage = String(lead?.stage || lead?.leadStage || lead?.status || lead?.lead_stage || lead?.priority || '').trim().toUpperCase();
  const nextStep = String(lead?.outcome?.next_step || lead?.next_step || '').toLowerCase();
  const numericStage = Number(lead?.stage || lead?.stageId || lead?.leadStageId);
  return stage === 'WON' || stage === 'CLOSED_WON' || numericStage === 6 || nextStep.includes('won') || nextStep.includes('closed') || nextStep.includes('closure');
};

export const isLostLead = (lead) => {
  const stage = String(lead?.stage || lead?.leadStage || lead?.status || lead?.lead_stage || lead?.priority || '').trim().toUpperCase();
  const nextStep = String(lead?.outcome?.next_step || lead?.next_step || '').toLowerCase();
  const numericStage = Number(lead?.stage || lead?.stageId || lead?.leadStageId);
  return stage === 'LOST' || stage === 'CLOSED_LOST' || numericStage === 7 || nextStep.includes('lost') || nextStep.includes('reject') || nextStep.includes('not interested');
};

export const isHotLead = (lead) => {
  const p = String(lead?.priority || lead?.leadType || lead?.lead_type || lead?.pitch_details?.lead_type || '').trim().toUpperCase();
  return p === 'HOT' || p === 'HIGH';
};

export const isWarmLead = (lead) => {
  const p = String(lead?.priority || lead?.leadType || lead?.lead_type || lead?.pitch_details?.lead_type || '').trim().toUpperCase();
  return p === 'WARM' || p === 'MEDIUM';
};

export const getCustomerRecordId = (customer) => {
  const id = customer?.id ?? customer?.customerId ?? customer?.customer_id ?? customer?.customerID ?? '';
  return id ? String(id) : '';
};

export const getMomCustomerId = (mom) => {
  const id =
    mom?.account_id ?? mom?.accountId ?? mom?.customer_id ?? mom?.customerId ??
    mom?.customerID ?? mom?.account?.id ?? mom?.customer?.id ?? '';
  return id ? String(id) : '';
};

export const getLeadCustomerId = (lead) => {
  const id =
    lead?.customerId ?? lead?.customer_id ?? lead?.customerID ??
    lead?.accountId ?? lead?.account_id ?? lead?.accountID ??
    lead?.customerMasterId ?? lead?.customer_master_id ??
    lead?.customer?.id ?? lead?.customer?.customerId ??
    lead?.account?.id ?? '';
  return id ? String(id) : '';
};

// Maps backend User objects to an ID -> Name map for fast O(1) lookups
export const buildUserNameMap = (users) => {
  const map = {};
  users.forEach((u) => {
    const id = String(u.id || u.userId || u.user_id || '').trim();
    const first = String(u.firstName || u.firstname || u.first_name || '').trim();
    const last = String(u.lastName || u.lastname || u.last_name || '').trim();
    const fullName = `${first} ${last}`.trim() || String(u.fullName || u.username || '');
    if (id && fullName) map[id] = fullName;
  });
  return map;
};

// The POC account is distinct from the similarly named Khushal Vanwani account.
const POC_USER_ID = '2';

const isPocOwner = ({ ownerId, owner }) => {
  if (ownerId === POC_USER_ID) return true;

  return [ownerId, owner].some(value => {
    const name = String(value ?? '').trim().replace(/\s+/g, ' ');
    return name === 'khushal vanwani' || /^khushal vanwani\s*\(\s*poc\s*\)$/i.test(name);
  });
};

const getCalendarMonthIndex = (value) => {
  const dateParts = typeof value === 'string' && value.trim().match(/^(\d{4})-(0[1-9]|1[0-2])(?:-|$)/);
  if (dateParts) return Number(dateParts[1]) * 12 + Number(dateParts[2]) - 1;
  const date = new Date(value);
  return date.getFullYear() * 12 + date.getMonth();
};

function ClosingNextMonthTag() {
  return (
    <span className="mb-2 inline-flex items-center gap-1 rounded border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 text-xs font-semibold text-sky-300">
      <Calendar size={12} aria-hidden="true" />
      Closing Next Month
    </span>
  );
}

const resolvePipelineOwner = (lead, mom, customer, userNameMap, users) => {
  const leadOwnerId = String(
    lead?.assignedTo || lead?.userId || lead?.user_id || lead?.createdBy || lead?.salesmanId || ''
  ).trim();
  const leadOwnerName = userNameMap[leadOwnerId] || lead?.ownerName || lead?.owner;
  if (leadOwnerName || isPocOwner({ ownerId: leadOwnerId })) {
    return { ownerId: leadOwnerId, owner: leadOwnerName || 'Unassigned' };
  }

  const ownerId = String(
    leadOwnerId ||
    mom?.userId || mom?.user_id || mom?.createdBy || mom?.assignedTo ||
    customer?.userId || customer?.user_id || customer?.assignedTo || ''
  ).trim();

  const momUserName = String(mom?.userName || mom?.username || '').trim();
  const pitchedByWhom = mom?.pitch_details?.pitched_by_whom || mom?.competition_and_history?.pitched_by_whom ||
    mom?.pitchByWhom || mom?.pitch_by_whom || mom?.pitchedByWhom || mom?.pitched_by_whom ||
    (momUserName.toLowerCase() !== 'unknown' ? momUserName : '') || customer?.salesPerson || '';

  let owner = userNameMap[ownerId];
  if (!owner && pitchedByWhom) {
    const pitchOwner = String(pitchedByWhom).trim();
    const getName = (user) => {
      const first = user.firstName || user.firstname || user.first_name || '';
      const last = user.lastName || user.lastname || user.last_name || '';
      return `${first} ${last}`.trim() || user.fullName || user.username || user.email || '';
    };
    const normalizedPitchOwner = pitchOwner.toLowerCase().replace(/\s+/g, ' ');
    const exactMatch = users.find(user => getName(user).trim().toLowerCase().replace(/\s+/g, ' ') === normalizedPitchOwner);
    const partialMatches = users.filter(user => {
      const normalizedName = getName(user).trim().toLowerCase().replace(/\s+/g, ' ');
      return normalizedName.startsWith(`${normalizedPitchOwner} `) || normalizedPitchOwner.startsWith(`${normalizedName} `);
    });
    const matchedUser = exactMatch || (partialMatches.length === 1 ? partialMatches[0] : null);
    if (matchedUser) {
      const matchedId = String(matchedUser.id || matchedUser.userId || matchedUser.user_id || '').trim();
      return { ownerId: matchedId || ownerId, owner: userNameMap[matchedId] || pitchOwner };
    }
    if (!['test', 'unknown', 'unassigned', 'n/a'].includes(normalizedPitchOwner)) {
      owner = pitchOwner;
    }
  }

  return { ownerId, owner: owner || 'Unassigned' };
};

export default function ChiefAdminLeadsDashboard() {
  // Tab and Filters State
  const [activeTab, setActiveTab] = useState('DASHBOARD');
  const [selectedRep, setSelectedRep] = useState('All Team Members');
  const [listRepFilter, setListRepFilter] = useState('ALL');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('ALL'); // 'ALL' | 'SALES_MANAGER' | 'OUTSIDER'
  const [isRoleDropdownOpen, setIsRoleDropdownOpen] = useState(false);
  const [roleSearchQuery, setRoleSearchQuery] = useState('');
  const roleDropdownRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date()); // Holds Date object for current Month/Year
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(new Date().getFullYear());
  const calendarModalRef = useRef(null);
  const monthInputRef = useRef(null);

  const MONTHS_LIST = [
    { short: 'Jan', full: 'January', index: 0 },
    { short: 'Feb', full: 'February', index: 1 },
    { short: 'Mar', full: 'March', index: 2 },
    { short: 'Apr', full: 'April', index: 3 },
    { short: 'May', full: 'May', index: 4 },
    { short: 'Jun', full: 'June', index: 5 },
    { short: 'Jul', full: 'July', index: 6 },
    { short: 'Aug', full: 'August', index: 7 },
    { short: 'Sep', full: 'September', index: 8 },
    { short: 'Oct', full: 'October', index: 9 },
    { short: 'Nov', full: 'November', index: 10 },
    { short: 'Dec', full: 'December', index: 11 },
  ];

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (roleDropdownRef.current && !roleDropdownRef.current.contains(e.target)) {
        setIsRoleDropdownOpen(false);
      }
      if (calendarModalRef.current && !calendarModalRef.current.contains(e.target)) {
        setIsCalendarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setPickerYear(selectedDate.getFullYear());
  }, [selectedDate]);

  const handlePillClick = (roleType) => {
    if (selectedRoleFilter === roleType) {
      setIsRoleDropdownOpen((prev) => !prev);
    } else {
      setSelectedRoleFilter(roleType);
      setIsRoleDropdownOpen(true);
    }
  };
  
  // Data State
  const [allLeads, setAllLeads] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [activeOutsiders, setActiveOutsiders] = useState([]);
  const [allMoms, setAllMoms] = useState([]);
  const [allCustomers, setAllCustomers] = useState([]);
  const [salesPersonGroups, setSalesPersonGroups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exportingReport, setExportingReport] = useState('');
  const [exportFeedback, setExportFeedback] = useState(null);

  // Card Expand States
  const [expandedLeads, setExpandedLeads] = useState({});

  // Initial Data Fetching
  const loadDashboardData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [leadsRes, usersRes, outsidersRes, momsRes, customersRes, managersRes, insideSalesRes] = await Promise.all([
        getAllLeads().catch((err) => {
          console.error("Failed to load leads:", err);
          return [];
        }),
        getAllUsers().catch((err) => {
          console.error("Failed to load users:", err);
          return [];
        }),
        getActiveOutsiders().catch((err) => {
          console.warn("Failed to load active outsiders:", err);
          return [];
        }),
        getAllMomDetails().catch((err) => {
          console.warn("Failed to load mom details:", err);
          return [];
        }),
        getAllCustomerDetails().catch((err) => {
          console.warn("Failed to load customer details:", err);
          return [];
        }),
        fetchSalesPersonList().catch(() => []),
        fetchInsideSalesList().catch(() => [])
      ]);

      const rawLeads = extractList(leadsRes);
      const rawUsers = extractList(usersRes);
      const rawOutsiders = extractList(outsidersRes);
      const rawMoms = extractList(momsRes);
      const rawCustomers = extractList(customersRes);

      // User ID Filtering: Filters out userId === '2' (system/test user)
      const cleanUsers = (Array.isArray(rawUsers) ? rawUsers : []).filter(user => {
        if (!user || typeof user !== 'object') return false;
        const uId = String(user.id || user.userId || user.user_id || '');
        if (uId === '2') {
          const username = String(user.username || '').toLowerCase();
          const email = String(user.email || '').toLowerCase();
          const firstName = String(user.firstName || user.firstname || user.first_name || '').toLowerCase();
          if (username.includes('test') || username.includes('system') || 
              email.includes('test') || email.includes('system') ||
              firstName.includes('test') || firstName.includes('system')) {
            return false;
          }
        }
        return true;
      });

      const salesTeams = [
        { label: 'Sales Managers', users: extractList(managersRes) },
        { label: 'Inside Sales', users: extractList(insideSalesRes) },
      ];
      const knownUsersById = new Map(
        cleanUsers
          .map(user => [String(user.id || user.userId || user.user_id || '').trim(), user])
          .filter(([id]) => id)
      );
      salesTeams.forEach(({ users }) => {
        users.forEach(user => {
          const ownerId = String(user?.id || user?.userId || user?.user_id || user?.salesPersonId || user?.salespersonId || '').trim();
          const firstName = user?.firstName || user?.firstname || user?.first_name || '';
          const lastName = user?.lastName || user?.lastname || user?.last_name || '';
          const fullName = `${firstName} ${lastName}`.trim() || user?.fullName || user?.name || user?.salesPersonName || user?.userName || user?.username || user?.email || '';
          if (!ownerId || !fullName || isPocOwner({ ownerId, owner: fullName })) return;
          const existingUser = knownUsersById.get(ownerId);
          knownUsersById.set(ownerId, {
            ...user,
            ...existingUser,
            id: ownerId,
            fullName: existingUser?.fullName || fullName,
            firstName: existingUser?.firstName || firstName,
            lastName: existingUser?.lastName || lastName,
          });
        });
      });
      const knownUsers = Array.from(knownUsersById.values());
      const knownUserIds = new Set(knownUsers.map(user => String(user.id || user.userId || user.user_id || '').trim()));

      const cleanLeads = (Array.isArray(rawLeads) ? rawLeads : [])
        .filter(lead => lead && typeof lead === 'object')
        .map(lead => ({
          ...lead,
          userId: lead.userId || lead.createdBy || lead.user_id || ''
        }))
        .filter(lead => {
          const uId = String(lead.userId || '');
          return !uId || knownUserIds.size === 0 || knownUserIds.has(uId);
        });

      const salesPeople = new Map();
      for (const { label, users } of salesTeams) {
        for (const user of users) {
          const ownerId = String(user?.id || user?.userId || user?.user_id || user?.salesPersonId || user?.salespersonId || '').trim();
          const first = user?.firstName || user?.firstname || user?.first_name || '';
          const last = user?.lastName || user?.lastname || user?.last_name || '';
          const owner = `${first} ${last}`.trim() || user?.fullName || user?.name || user?.salesPersonName || user?.userName || user?.username || user?.email || '';
          if (ownerId && owner && !isPocOwner({ ownerId, owner })) {
            salesPeople.set(ownerId, { ownerId, owner, label });
          }
        }
      }
      setSalesPersonGroups(salesTeams.map(({ label }) => ({
        label,
        people: Array.from(salesPeople.values())
          .filter(person => person.label === label)
          .sort((a, b) => a.owner.localeCompare(b.owner)),
      })));
      setListRepFilter(current => salesPeople.has(current) ? current : 'ALL');
      setAllLeads(cleanLeads);
      setAllUsers(knownUsers);
      setActiveOutsiders(Array.isArray(rawOutsiders) ? rawOutsiders : []);
      setAllMoms(Array.isArray(rawMoms) ? rawMoms : []);
      setAllCustomers(Array.isArray(rawCustomers) ? rawCustomers : []);
    } catch (err) {
      console.error("Error loading dashboard master data:", err);
      setError("Unable to retrieve dashboard metrics. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDashboardData();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // Helper to get role (Outsider vs Sales Manager)
  const getUserRole = (repName) => {
    if (!repName || repName === 'All Team Members') return null;
    const cleanRep = String(repName).trim().toLowerCase();

    // 1. Check if rep is in activeOutsiders returned by the API
    const isInOutsidersApi = (Array.isArray(activeOutsiders) ? activeOutsiders : []).some(o => {
      if (!o || typeof o !== 'object') return false;
      const first = String(o.firstName || o.firstname || o.first_name || '').trim();
      const last = String(o.lastName || o.lastname || o.last_name || '').trim();
      const fullName = `${first} ${last}`.trim() || String(o.fullName || o.name || o.username || o.email || '').trim();
      const uid = String(o.id || o.userId || o.user_id || '').trim();
      return fullName.toLowerCase() === cleanRep || uid === cleanRep;
    });

    if (isInOutsidersApi) return 'Outsider';

    // 2. Search in allUsers
    const user = (Array.isArray(allUsers) ? allUsers : []).find(u => {
      if (!u || typeof u !== 'object') return false;
      const first = String(u.firstName || u.firstname || u.first_name || '').trim();
      const last = String(u.lastName || u.lastname || u.last_name || '').trim();
      const fullName = `${first} ${last}`.trim() || String(u.fullName || u.name || u.username || u.email || '').trim();
      const uid = String(u.id || u.userId || u.user_id || '').trim();
      return fullName.toLowerCase() === cleanRep || uid === cleanRep;
    });

    if (user) {
      const userStr = JSON.stringify(user).toLowerCase();
      if (userStr.includes('outsider') || userStr.includes('outside') || user.isOutside || user.isOutsider) {
        return 'Outsider';
      }
    }

    // 3. Fallback: Check if lead records for rep contain outsider role markers
    const lead = (Array.isArray(mappedLeads) ? mappedLeads : []).find(l => l && String(l.owner || '').trim().toLowerCase() === cleanRep);
    if (lead) {
      const leadStr = JSON.stringify(lead).toLowerCase();
      if (leadStr.includes('outsider') || leadStr.includes('outside')) return 'Outsider';
    }

    return 'Sales Manager';
  };

  // Month navigation handlers
  const handlePrevMonth = () => {
    setSelectedDate(date => new Date(date.getFullYear(), date.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setSelectedDate(date => new Date(date.getFullYear(), date.getMonth() + 1, 1));
  };

  const getYearMonthString = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  };

  const getMonthYearDisplayName = (date) => {
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const getFormattedMonthLabel = (date) => {
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  // 1. Build fast User ID -> Name lookup map
  const userNameMap = useMemo(() => {
    return buildUserNameMap(allUsers);
  }, [allUsers]);

  // 1.5. Build dynamic unified pipeline items (combining direct leads, customer master, and MOM details)
  const unifiedLeads = useMemo(() => {
    const rawLeads = extractList(allLeads);
    const rawCustomers = extractList(allCustomers);
    const rawMoms = extractList(allMoms);

    const customerMap = {};
    const companyToId = {};
    rawCustomers.forEach((c) => {
      const id = getCustomerRecordId(c);
      if (!id) return;
      customerMap[id] = c;
      const compName = (c.companyName || c.customerName || c.name || c.accountName || '').trim().toLowerCase();
      if (compName && !companyToId[compName]) companyToId[compName] = id;
    });

    const sortedMoms = [...rawMoms].sort((a, b) => {
      const left = Number(a?.id || new Date(a?.createdAt || a?.updatedAt || 0).getTime() || 0);
      const right = Number(b?.id || new Date(b?.createdAt || b?.updatedAt || 0).getTime() || 0);
      return left - right;
    });

    const latestMomByCustomer = {};
    const companyToMom = {};
    sortedMoms.forEach((mom) => {
      const customerId = getMomCustomerId(mom);
      if (customerId) {
        latestMomByCustomer[customerId] = mom;
      }
      const compName = (mom.companyName || mom.customerName || mom.accountName || mom.company || '').trim().toLowerCase();
      if (compName) {
        companyToMom[compName] = mom;
      }
    });

    const resolveLeadCustomerId = (lead) => {
      const directId = getLeadCustomerId(lead);
      if (directId && customerMap[directId]) return directId;
      const compName = (lead?.company || lead?.companyName || lead?.customerName || lead?.accountName || '').trim().toLowerCase();
      const mappedId = companyToId[compName];
      if (mappedId && customerMap[mappedId]) return mappedId;
      return directId || '';
    };

    const rows = [];
    const processedCustomerIds = new Set();
    const processedMomIds = new Set();

    rawLeads.forEach((lead) => {
      const customerId = resolveLeadCustomerId(lead);
      const customer = customerId ? customerMap[customerId] : null;
      const compName = (lead?.company || lead?.companyName || lead?.customerName || lead?.accountName || '').trim().toLowerCase();
      const matchedMom = (customerId && latestMomByCustomer[customerId]) || companyToMom[compName] || null;

      if (customerId) processedCustomerIds.add(customerId);
      if (matchedMom?.id) processedMomIds.add(String(matchedMom.id));

      rows.push({
        lead,
        mom: matchedMom,
        customer,
        isMomOnly: false
      });
    });

    Object.entries(customerMap).forEach(([customerId, customer]) => {
      if (processedCustomerIds.has(customerId)) return;
      const mom = latestMomByCustomer[customerId];
      if (mom && (!mom.id || !processedMomIds.has(String(mom.id)))) {
        if (mom.id) processedMomIds.add(String(mom.id));
        processedCustomerIds.add(customerId);
        rows.push({
          lead: null,
          mom,
          customer,
          isMomOnly: true
        });
      }
    });

    sortedMoms.forEach((mom) => {
      const momIdStr = mom?.id ? String(mom.id) : '';
      if (momIdStr && processedMomIds.has(momIdStr)) return;

      const customerId = getMomCustomerId(mom);
      if (customerId && processedCustomerIds.has(customerId)) return;

      if (momIdStr) processedMomIds.add(momIdStr);
      if (customerId) processedCustomerIds.add(customerId);

      rows.push({
        lead: null,
        mom,
        customer: customerId ? customerMap[customerId] : null,
        isMomOnly: true
      });
    });

    return rows.flatMap(row => {
      const { lead, mom, customer } = row;
      const ownership = resolvePipelineOwner(lead, mom, customer, userNameMap, allUsers);
      if (ownership.owner === 'Unassigned' || isPocOwner(ownership)) return [];

      // An excluded meeting can be linked to another rep's lead on a shared account.
      const linkedMom = mom && isPocOwner(resolvePipelineOwner(null, mom, customer, userNameMap, allUsers))
        ? null
        : mom;
      return [{ ...row, mom: linkedMom, ...ownership }];
    });
  }, [allLeads, allCustomers, allMoms, userNameMap, allUsers]);

  // 2. Include the selected month's records and open leads with a next-month close date.
  const mappedLeads = useMemo(() => {
    const selectedMonth = getCalendarMonthIndex(selectedDate);
    return unifiedLeads
      .map(({ lead, mom, customer, isMomOnly, ownerId, owner }) => {
        const pitch = mom?.pitch_details || {};
        const outcome = mom?.outcome || {};

        const company = 
          lead?.companyName || lead?.company || lead?.customerName ||
          customer?.companyName || customer?.customerName || customer?.name ||
          mom?.companyName || mom?.customerName || mom?.accountName || mom?.company ||
          'Unnamed Company';

        const contactName =
          lead?.contactName || lead?.contact ||
          customer?.contactPerson || customer?.contactPersonName || customer?.name ||
          mom?.contactPersonName || mom?.contactName ||
          'Unassigned';

        const rawBudget = lead?.dealValue || lead?.value || lead?.budget || pitch?.budget || mom?.budget || mom?.dealValue || '';
        const numericValue = parseDealValue(rawBudget);

        const won = isWonLead(lead) || isWonLead(mom);
        const lost = isLostLead(lead) || isLostLead(mom);
        const hot = isHotLead(lead) || isHotLead(mom);
        const warm = isWarmLead(lead) || isWarmLead(mom) || (isMomOnly && !won && !lost && !hot);

        let priority = 'Other';
        if (won) priority = 'Won';
        else if (lost) priority = 'Lost';
        else if (hot) priority = 'Hot';
        else if (warm) priority = 'Warm';

        const expectedCloseDate = lead?.expectedCloseDate || lead?.expected_close_date || '';
        const date = expectedCloseDate || outcome?.follow_up_date || mom?.follow_up_date || mom?.meetingDate || mom?.createdAt || lead?.createdAt || '';
        const isClosingNextMonth = Boolean(expectedCloseDate) && !won && !lost &&
          getCalendarMonthIndex(expectedCloseDate) === selectedMonth + 1;

        return {
          ...(lead || {}),
          id: lead?.id || (mom ? `mom-${mom.id}` : `lead-${Math.random()}`),
          ownerId,
          owner,
          company,
          contactName,
          value: numericValue,
          rawBudget,
          priority,
          isWon: won,
          isLost: lost,
          isHot: hot,
          isWarm: warm,
          isMomOnly,
          expectedCloseDate,
          isClosingNextMonth,
          date,
          leadData: lead,
          momData: mom,
          customerData: customer
        };
      })
      .filter(item => !item.date || item.isClosingNextMonth || getCalendarMonthIndex(item.date) === selectedMonth);
  }, [unifiedLeads, selectedDate]);

  // Subset filters
  const hotLeads = useMemo(() => mappedLeads.filter(l => l.isHot && !l.isWon && !l.isLost), [mappedLeads]);
  const warmLeads = useMemo(() => mappedLeads.filter(l => l.isWarm && !l.isWon && !l.isLost), [mappedLeads]);
  const wonLeads = useMemo(() => mappedLeads.filter(l => l.isWon), [mappedLeads]);
  const lostLeads = useMemo(() => mappedLeads.filter(l => l.isLost), [mappedLeads]);

  // 3. Top-Level Summary Metrics (Global values for the selected month)
  const summary = useMemo(() => {
    const grandTotal = mappedLeads.reduce((sum, l) => sum + l.value, 0);
    const hotTotal = hotLeads.reduce((sum, l) => sum + l.value, 0);
    const warmTotal = warmLeads.reduce((sum, l) => sum + l.value, 0);
    const wonTotal = wonLeads.reduce((sum, l) => sum + l.value, 0);
    const lostTotal = lostLeads.reduce((sum, l) => sum + l.value, 0);
    return {
      grandTotal,
      hotTotal,
      warmTotal,
      wonTotal,
      lostTotal,
      count: mappedLeads.length,
      wonCount: wonLeads.length,
      lostCount: lostLeads.length
    };
  }, [mappedLeads, hotLeads, warmLeads, wonLeads, lostLeads]);

  // 4. Extract unique sales representatives for select buttons/dropdown
  const SALES_REPS = useMemo(() => {
    const names = new Set(mappedLeads.map(l => l.owner).filter(Boolean));
    const list = Array.from(names);
    
    let filteredList = list;
    if (selectedRoleFilter === 'SALES_MANAGER') {
      filteredList = list.filter(name => getUserRole(name) === 'Sales Manager');
    } else if (selectedRoleFilter === 'OUTSIDER') {
      filteredList = list.filter(name => getUserRole(name) === 'Outsider');
    }

    return ['All Team Members', ...filteredList.sort()];
  }, [mappedLeads, selectedRoleFilter, allUsers]);

  const salesManagerRepsList = useMemo(() => {
    const names = Array.from(new Set(mappedLeads.map((l) => l.owner).filter(Boolean)));
    return names.filter((name) => getUserRole(name) === 'Sales Manager').map((name) => ({ name, role: 'Sales Manager' }));
  }, [mappedLeads, allUsers]);

  const outsiderRepsList = useMemo(() => {
    const names = Array.from(new Set(mappedLeads.map((l) => l.owner).filter(Boolean)));
    return names.filter((name) => getUserRole(name) === 'Outsider').map((name) => ({ name, role: 'Outsider' }));
  }, [mappedLeads, allUsers]);

  const filteredDropdownList = useMemo(() => {
    let list = [];
    if (selectedRoleFilter === 'SALES_MANAGER') {
      list = salesManagerRepsList;
    } else if (selectedRoleFilter === 'OUTSIDER') {
      list = outsiderRepsList;
    } else {
      const names = Array.from(new Set(mappedLeads.map((l) => l.owner).filter(Boolean)));
      list = names.map((name) => ({ name, role: getUserRole(name) }));
    }

    if (roleSearchQuery.trim()) {
      const q = roleSearchQuery.toLowerCase();
      list = list.filter((m) => m.name.toLowerCase().includes(q));
    }
    return list;
  }, [selectedRoleFilter, salesManagerRepsList, outsiderRepsList, mappedLeads, allUsers, roleSearchQuery]);

  // 5. Ownership breakdown (Group by owner to show individual summaries)
  const ownershipSummary = useMemo(() => {
    const byOwner = {};
    
    mappedLeads.forEach(lead => {
      const owner = lead.owner;
      if (!byOwner[owner]) {
        byOwner[owner] = { 
          hotDeals: 0, 
          hotValue: 0, 
          warmDeals: 0, 
          warmValue: 0, 
          wonDeals: 0,
          wonValue: 0,
          lostDeals: 0,
          lostValue: 0,
          totalDeals: 0, 
          totalValue: 0, 
          largestCompany: '', 
          largestValue: 0,
          largestOpportunity: null
        };
      }
      
      const entry = byOwner[owner];
      entry.totalDeals += 1;
      entry.totalValue += lead.value;
      
      if (lead.isWon) {
        entry.wonDeals += 1;
        entry.wonValue += lead.value;
      } else if (lead.isLost) {
        entry.lostDeals += 1;
        entry.lostValue += lead.value;
      } else if (lead.isHot) {
        entry.hotDeals += 1;
        entry.hotValue += lead.value;
      } else if (lead.isWarm) {
        entry.warmDeals += 1;
        entry.warmValue += lead.value;
      }
      
      // Check if this is the owner's largest account opportunity
      if (lead.value > entry.largestValue) {
        entry.largestValue = lead.value;
        entry.largestCompany = lead.company;
        entry.largestOpportunity = lead;
      }
    });

    return Object.entries(byOwner).map(([owner, d]) => ({
      owner,
      totalDeals: d.totalDeals,
      totalValue: d.totalValue,
      hotDeals: d.hotDeals,
      hotValue: d.hotValue,
      warmDeals: d.warmDeals,
      warmValue: d.warmValue,
      wonDeals: d.wonDeals,
      wonValue: d.wonValue,
      lostDeals: d.lostDeals,
      lostValue: d.lostValue,
      largestCompany: d.largestCompany,
      largestValue: d.largestValue,
      largestOpportunity: d.largestOpportunity
    })).sort((a, b) => b.totalValue - a.totalValue);
  }, [mappedLeads]);

  // 6. Selected Representative Context
  const currentOwnerData = useMemo(() => {
    if (selectedRep === 'All Team Members') {
      // When combined, calculate the largest single opportunity across all sales reps
      const bestDeal = ownershipSummary.reduce((best, r) => (r.largestValue > (best.largestValue || 0) ? r : best), {});
      return {
        owner: 'All Team Members',
        totalDeals: mappedLeads.length,
        totalValue: summary.grandTotal,
        hotDeals: hotLeads.length,
        hotValue: summary.hotTotal,
        warmDeals: warmLeads.length,
        warmValue: summary.warmTotal,
        wonDeals: wonLeads.length,
        wonValue: summary.wonTotal,
        lostDeals: lostLeads.length,
        lostValue: summary.lostTotal,
        largestCompany: bestDeal.largestCompany || '',
        largestValue: bestDeal.largestValue || 0,
        largestOpportunity: bestDeal.largestOpportunity || null
      };
    }
    return ownershipSummary.find(x => x.owner.toLowerCase() === selectedRep.toLowerCase()) || null;
  }, [selectedRep, ownershipSummary, mappedLeads, summary, hotLeads, warmLeads, wonLeads, lostLeads]);

  // Console log active pipelines calculation whenever selected representative or month data updates
  useEffect(() => {
    if (!currentOwnerData) return;

    const repName = currentOwnerData.owner;
    const leadsForRep = selectedRep === 'All Team Members'
      ? mappedLeads
      : mappedLeads.filter(l => l.owner.toLowerCase() === selectedRep.toLowerCase());

    const hotCount = leadsForRep.filter(l => l.isHot && !l.isWon && !l.isLost).length;
    const warmCount = leadsForRep.filter(l => l.isWarm && !l.isWon && !l.isLost).length;
    const wonCount = leadsForRep.filter(l => l.isWon).length;
    const lostCount = leadsForRep.filter(l => l.isLost).length;
    const otherCount = leadsForRep.filter(l => !l.isHot && !l.isWarm && !l.isWon && !l.isLost).length;

    console.group(`📊 [Active Pipeline Deals Calculation] - Representative: ${repName}`);
    console.log(`Selected Period: ${getMonthYearDisplayName(selectedDate)}`);
    console.log(`Total Active Pipelines (Deals Count): ${leadsForRep.length}`);
    console.log(`Calculation Breakdown:`);
    console.log(`  - 🔥 Hot Deals: ${hotCount}`);
    console.log(`  - ☀️ Warm Deals: ${warmCount}`);
    console.log(`  - 🏆 Won Deals: ${wonCount}`);
    console.log(`  - ❌ Lost Deals: ${lostCount}`);
    console.log(`  - 📋 Other/Neutral Deals: ${otherCount}`);
    console.log(`Formula: Total Deals = Hot (${hotCount}) + Warm (${warmCount}) + Won (${wonCount}) + Lost (${lostCount}) + Other (${otherCount}) = ${leadsForRep.length}`);
    console.log(`All Deals List for ${repName}:`, leadsForRep);
    console.groupEnd();
  }, [currentOwnerData, selectedRep, mappedLeads, selectedDate]);


  // Leads filtered for dashboard graphs based on representative selection
  const filteredLeadsForCharts = useMemo(() => {
    if (selectedRep === 'All Team Members') {
      return mappedLeads;
    }
    return mappedLeads.filter(l => l.owner.toLowerCase() === selectedRep.toLowerCase());
  }, [mappedLeads, selectedRep]);

  // Dynamic Weekly Partitions for Dashboard Charts
  const weeklyMetrics = useMemo(() => {
    const weeks = [
      { name: 'W1', hot: 0, warm: 0 },
      { name: 'W2', hot: 0, warm: 0 },
      { name: 'W3', hot: 0, warm: 0 },
      { name: 'W4', hot: 0, warm: 0 },
    ];

    filteredLeadsForCharts.forEach(l => {
      if (!l.date || l.isClosingNextMonth) return;
      const d = new Date(l.date);
      if (isNaN(d.getTime())) return;
      const day = d.getDate();
      
      let wIdx = 0;
      if (day > 21) wIdx = 3;
      else if (day > 14) wIdx = 2;
      else if (day > 7) wIdx = 1;

      if (l.priority === 'Hot') {
        weeks[wIdx].hot += l.value;
      } else if (l.priority === 'Warm') {
        weeks[wIdx].warm += l.value;
      }
    });

    return weeks;
  }, [filteredLeadsForCharts]);

  // Dynamic 6-Month Cumulative Pipeline Data (Last 6 Months)
  const lastSixMonthsCumulative = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(selectedDate.getFullYear(), selectedDate.getMonth() - i, 1);
      months.push({
        date: d,
        name: d.toLocaleString('en-US', { month: 'short' }),
        year: d.getFullYear(),
        monthIndex: d.getMonth(),
        value: 0,
        cumulativeValue: 0
      });
    }

    unifiedLeads.forEach(({ lead, mom, owner }) => {
      const pitch = mom?.pitch_details || {};

      if (selectedRep !== 'All Team Members' && owner.toLowerCase() !== selectedRep.toLowerCase()) {
        return;
      }

      const outcome = mom?.outcome || {};
      const dateStr = lead?.expectedCloseDate || lead?.expected_close_date || outcome?.follow_up_date || mom?.follow_up_date || mom?.meetingDate || mom?.createdAt || lead?.createdAt || '';
      if (!dateStr) return;
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return;
      const leadYear = d.getFullYear();
      const leadMonth = d.getMonth();

      const match = months.find(m => m.year === leadYear && m.monthIndex === leadMonth);
      if (match) {
        const valStr = lead?.dealValue || lead?.deal_value || lead?.value || lead?.budget || pitch?.budget || mom?.budget || mom?.dealValue || 0;
        match.value += parseDealValue(valStr);
      }
    });

    let runningSum = 0;
    months.forEach(m => {
      runningSum += m.value;
      m.cumulativeValue = runningSum;
    });

    return months;
  }, [unifiedLeads, selectedDate, selectedRep]);

  // Targets Metrics progress calculations
  const targetMetrics = useMemo(() => {
    const actualValue = filteredLeadsForCharts.reduce((sum, l) => sum + l.value, 0);
    const actualDeals = filteredLeadsForCharts.length;

    const targetValue = Math.max(actualValue * 1.25, 20000000); 
    const targetDeals = Math.max(Math.round(actualDeals * 1.3), 10); 

    const valuePct = Math.min(Math.round((actualValue / targetValue) * 100), 100) || 0;
    const dealsPct = Math.min(Math.round((actualDeals / targetDeals) * 100), 100) || 0;

    return {
      targetValue,
      targetDeals,
      valuePct,
      dealsPct,
      actualValue,
      actualDeals
    };
  }, [filteredLeadsForCharts]);

  // Renderers for dynamic SVG-based analytics graphics
  const renderPipelineActivityTrends = () => {
    const maxVal = Math.max(...weeklyMetrics.map(w => Math.max(w.hot, w.warm)), 1000000);
    const getX = (i) => 50 + i * 100;
    const getY = (val) => 150 - (val / maxVal * 100);

    const hotPath = weeklyMetrics.length > 0 
      ? `M ${getX(0)} ${getY(weeklyMetrics[0].hot)} ` +
        `C ${getX(0) + 50} ${getY(weeklyMetrics[0].hot)}, ${getX(1) - 50} ${getY(weeklyMetrics[1].hot)}, ${getX(1)} ${getY(weeklyMetrics[1].hot)} ` +
        `C ${getX(1) + 50} ${getY(weeklyMetrics[1].hot)}, ${getX(2) - 50} ${getY(weeklyMetrics[2].hot)}, ${getX(2)} ${getY(weeklyMetrics[2].hot)} ` +
        `C ${getX(2) + 50} ${getY(weeklyMetrics[2].hot)}, ${getX(3) - 50} ${getY(weeklyMetrics[3].hot)}, ${getX(3)} ${getY(weeklyMetrics[3].hot)}`
      : '';

    const warmPath = weeklyMetrics.length > 0 
      ? `M ${getX(0)} ${getY(weeklyMetrics[0].warm)} ` +
        `C ${getX(0) + 50} ${getY(weeklyMetrics[0].warm)}, ${getX(1) - 50} ${getY(weeklyMetrics[1].warm)}, ${getX(1)} ${getY(weeklyMetrics[1].warm)} ` +
        `C ${getX(1) + 50} ${getY(weeklyMetrics[1].warm)}, ${getX(2) - 50} ${getY(weeklyMetrics[2].warm)}, ${getX(2)} ${getY(weeklyMetrics[2].warm)} ` +
        `C ${getX(2) + 50} ${getY(weeklyMetrics[2].warm)}, ${getX(3) - 50} ${getY(weeklyMetrics[3].warm)}, ${getX(3)} ${getY(weeklyMetrics[3].warm)}`
      : '';

    return (
      <div className="glass-panel" style={{ padding: '20px', background: 'rgba(30, 41, 59, 0.4)' }}>
        <div className="flex justify-between items-center mb-4">
          <div>
            <h4 style={{ fontSize: '15px', color: '#f8fafc', fontWeight: '700' }}>Pipeline Activity Trends</h4>
            <p className="text-muted" style={{ fontSize: '11px' }}>Weekly Hot vs Warm lead volumes</p>
          </div>
          <div className="flex gap-3 text-[11px]">
            <span className="flex items-center gap-1.5"><span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f43f5e' }} />Hot</span>
            <span className="flex items-center gap-1.5"><span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#fbbf24' }} />Warm</span>
          </div>
        </div>

        <svg width="100%" height="160" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid meet">
          <line x1="40" y1="50" x2="360" y2="50" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
          <line x1="40" y1="100" x2="360" y2="100" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
          <line x1="40" y1="150" x2="360" y2="150" stroke="rgba(255,255,255,0.1)" />

          <path d={hotPath} fill="none" stroke="#f43f5e" strokeWidth="3.5" strokeLinecap="round" />
          <path d={warmPath} fill="none" stroke="#fbbf24" strokeWidth="3.5" strokeLinecap="round" />

          {weeklyMetrics.map((w, idx) => (
            <g key={idx}>
              <circle cx={getX(idx)} cy={getY(w.hot)} r="5" fill="#f43f5e" stroke="#0f172a" strokeWidth="1.5" />
              <circle cx={getX(idx)} cy={getY(w.warm)} r="5" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.5" />
              <text x={getX(idx)} y="170" fill="#94a3b8" fontSize="10" textAnchor="middle" fontWeight="600">{w.name}</text>
            </g>
          ))}

          <text x="35" y="54" fill="#64748b" fontSize="9" textAnchor="end">{formatValue(maxVal)}</text>
          <text x="35" y="104" fill="#64748b" fontSize="9" textAnchor="end">{formatValue(maxVal / 2)}</text>
          <text x="35" y="154" fill="#64748b" fontSize="9" textAnchor="end">0</text>
        </svg>
      </div>
    );
  };

  const renderWeeklyValueDistribution = () => {
    const maxVal = Math.max(...weeklyMetrics.map(w => Math.max(w.hot, w.warm)), 1000000);
    const getBarHeight = (val) => (val / maxVal) * 100;

    return (
      <div className="glass-panel" style={{ padding: '20px', background: 'rgba(30, 41, 59, 0.4)' }}>
        <div className="flex justify-between items-center mb-4">
          <div>
            <h4 style={{ fontSize: '15px', color: '#f8fafc', fontWeight: '700' }}>Weekly Value Distribution</h4>
            <p className="text-muted" style={{ fontSize: '11px' }}>Pipeline valuations group by temperature</p>
          </div>
          <div className="flex gap-3 text-[11px]">
            <span className="flex items-center gap-1.5"><span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#f43f5e' }} />Hot</span>
            <span className="flex items-center gap-1.5"><span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#fbbf24' }} />Warm</span>
          </div>
        </div>

        <svg width="100%" height="160" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid meet">
          <line x1="40" y1="50" x2="360" y2="50" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
          <line x1="40" y1="100" x2="360" y2="100" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
          <line x1="40" y1="150" x2="360" y2="150" stroke="rgba(255,255,255,0.1)" />

          {weeklyMetrics.map((w, idx) => {
            const groupX = 40 + idx * 80;
            const hotH = getBarHeight(w.hot);
            const warmH = getBarHeight(w.warm);
            return (
              <g key={idx}>
                <rect 
                  x={groupX + 15} 
                  y={150 - hotH} 
                  width="16" 
                  height={Math.max(hotH, 2)} 
                  rx="3" 
                  fill="url(#hotBarGrad)" 
                  style={{ transition: 'all 0.3s' }}
                />
                <rect 
                  x={groupX + 35} 
                  y={150 - warmH} 
                  width="16" 
                  height={Math.max(warmH, 2)} 
                  rx="3" 
                  fill="url(#warmBarGrad)" 
                  style={{ transition: 'all 0.3s' }}
                />
                <text x={groupX + 33} y="170" fill="#94a3b8" fontSize="10" textAnchor="middle" fontWeight="600">{w.name}</text>
              </g>
            );
          })}

          <text x="35" y="54" fill="#64748b" fontSize="9" textAnchor="end">{formatValue(maxVal)}</text>
          <text x="35" y="104" fill="#64748b" fontSize="9" textAnchor="end">{formatValue(maxVal / 2)}</text>
          <text x="35" y="154" fill="#64748b" fontSize="9" textAnchor="end">0</text>

          <defs>
            <linearGradient id="hotBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="100%" stopColor="#be185d" stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id="warmBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#b45309" stopOpacity="0.8" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  };

  const renderCumulativePipelineGrowth = () => {
    const maxCum = Math.max(...lastSixMonthsCumulative.map(m => m.cumulativeValue), 1000000);
    const getX = (i) => 45 + i * 64;
    const getY = (val) => 150 - (val / maxCum * 100);

    let growthPath = '';
    if (lastSixMonthsCumulative.length > 0) {
      growthPath = `M ${getX(0)} ${getY(lastSixMonthsCumulative[0].cumulativeValue)}`;
      for (let i = 1; i < lastSixMonthsCumulative.length; i++) {
        const xPrev = getX(i - 1);
        const yPrev = getY(lastSixMonthsCumulative[i - 1].cumulativeValue);
        const xCurr = getX(i);
        const yCurr = getY(lastSixMonthsCumulative[i].cumulativeValue);
        const cpX1 = xPrev + 32;
        const cpY1 = yPrev;
        const cpX2 = xCurr - 32;
        const cpY2 = yCurr;
        growthPath += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${xCurr} ${yCurr}`;
      }
    }

    const areaPath = growthPath 
      ? `${growthPath} L ${getX(5)} 150 L ${getX(0)} 150 Z`
      : '';

    return (
      <div className="glass-panel" style={{ padding: '20px', background: 'rgba(30, 41, 59, 0.4)' }}>
        <div className="flex justify-between items-center mb-4">
          <div>
            <h4 style={{ fontSize: '15px', color: '#f8fafc', fontWeight: '700' }}>Cumulative Pipeline Growth</h4>
            <p className="text-muted" style={{ fontSize: '11px' }}>Last 6 months cumulative pipeline value</p>
          </div>
          <div style={{ fontSize: '11px', color: '#60a5fa', fontWeight: '600' }}>
            Period Total: <RunningNumber value={lastSixMonthsCumulative[5]?.cumulativeValue || 0} formatter={formatValue} />
          </div>
        </div>

        <svg width="100%" height="160" viewBox="0 0 400 180" preserveAspectRatio="xMidYMid meet">
          <line x1="30" y1="50" x2="380" y2="50" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
          <line x1="30" y1="100" x2="380" y2="100" stroke="rgba(255,255,255,0.05)" strokeDasharray="3 3" />
          <line x1="30" y1="150" x2="380" y2="150" stroke="rgba(255,255,255,0.1)" />

          <path d={growthPath} fill="none" stroke="#60a5fa" strokeWidth="5" strokeLinecap="round" opacity="0.15" />
          <path d={areaPath} fill="url(#areaBlueGrad)" opacity="0.3" />
          <path d={growthPath} fill="none" stroke="#3b82f6" strokeWidth="3.5" strokeLinecap="round" />

          {lastSixMonthsCumulative.map((m, idx) => (
            <g key={idx}>
              <circle cx={getX(idx)} cy={getY(m.cumulativeValue)} r="6" fill="#3b82f6" stroke="#0f172a" strokeWidth="2" />
              <text x={getX(idx)} y="170" fill="#94a3b8" fontSize="10" textAnchor="middle" fontWeight="600">{m.name}</text>
            </g>
          ))}

          <text x="35" y="54" fill="#64748b" fontSize="9" textAnchor="end">{formatValue(maxCum)}</text>
          <text x="35" y="104" fill="#64748b" fontSize="9" textAnchor="end">{formatValue(maxCum / 2)}</text>
          <text x="35" y="154" fill="#64748b" fontSize="9" textAnchor="end">0</text>

          <defs>
            <linearGradient id="areaBlueGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    );
  };

  const renderRealityVsTarget = () => {
    const r = 30;
    const circ = 2 * Math.PI * r; 

    const valueOffset = circ - (targetMetrics.valuePct / 100 * circ);
    const dealsOffset = circ - (targetMetrics.dealsPct / 100 * circ);

    return (
      <div className="glass-panel" style={{ padding: '20px', background: 'rgba(30, 41, 59, 0.4)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <div>
          <h4 style={{ fontSize: '15px', color: '#f8fafc', fontWeight: '700' }}>Reality vs Target</h4>
          <p className="text-muted" style={{ fontSize: '11px', marginBottom: '16px' }}>Current performance vs target benchmarks</p>
        </div>

        <div className="grid grid-cols-2 gap-4 items-center justify-items-center" style={{ flex: 1, padding: '10px 0' }}>
          <div className="flex flex-col items-center gap-2">
            <div style={{ position: 'relative', width: '80px', height: '80px' }}>
              <svg width="80" height="80" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
                <circle 
                  cx="40" 
                  cy="40" 
                  r={r} 
                  fill="none" 
                  stroke="#10b981" 
                  strokeWidth="6" 
                  strokeDasharray={circ}
                  strokeDashoffset={dealsOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 40 40)"
                  style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '14px', fontWeight: '800', color: '#fff' }}><RunningNumber value={targetMetrics.dealsPct} />%</span>
              </div>
            </div>
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8' }}>Deals Target</span>
            <span style={{ fontSize: '10px', color: '#64748b' }}>(<RunningNumber value={targetMetrics.actualDeals} /> / <RunningNumber value={targetMetrics.targetDeals} />)</span>
          </div>

          <div className="flex flex-col items-center gap-2">
            <div style={{ position: 'relative', width: '80px', height: '80px' }}>
              <svg width="80" height="80" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="6" />
                <circle 
                  cx="40" 
                  cy="40" 
                  r={r} 
                  fill="none" 
                  stroke="#60a5fa" 
                  strokeWidth="6" 
                  strokeDasharray={circ}
                  strokeDashoffset={valueOffset}
                  strokeLinecap="round"
                  transform="rotate(-90 40 40)"
                  style={{ transition: 'stroke-dashoffset 0.8s ease' }}
                />
              </svg>
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '14px', fontWeight: '800', color: '#fff' }}><RunningNumber value={targetMetrics.valuePct} />%</span>
              </div>
            </div>
            <span style={{ fontSize: '11px', fontWeight: '700', color: '#94a3b8' }}>Valuation Target</span>
            <span style={{ fontSize: '10px', color: '#64748b' }}>(<RunningNumber value={targetMetrics.actualValue} formatter={formatValue} /> / <RunningNumber value={targetMetrics.targetValue} formatter={formatValue} />)</span>
          </div>
        </div>
      </div>
    );
  };

  // Toggle single lead card expanded details
  const toggleLeadExpand = (leadId) => {
    setExpandedLeads(prev => ({
      ...prev,
      [leadId]: !prev[leadId]
    }));
  };

  const getFilteredList = (tab) => {
    let filtered = mappedLeads.filter(lead => {
      if (tab === 'HOT') return lead.isHot && !lead.isWon && !lead.isLost;
      if (tab === 'WARM') return lead.isWarm && !lead.isWon && !lead.isLost;
      if (tab === 'WON') return lead.isWon;
      if (tab === 'LOST') return lead.isLost;
      if (tab === 'NEXT_MONTH') return lead.isClosingNextMonth;
      return false;
    });

    // Apply Rep Chip Filter
    if (listRepFilter !== 'ALL') {
      filtered = filtered.filter(l => l.ownerId === listRepFilter);
    }

    // Apply Text Search Query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(l => {
        const company = (l.company || '').toLowerCase();
        const contactName = (l.contactName || '').toLowerCase();
        const product = (l.product || '').toLowerCase();
        const notes = (l.notes || '').toLowerCase();
        const stage = String(l.stage || '').toLowerCase();
        const repName = l.owner.toLowerCase();

        return company.includes(query) || 
               contactName.includes(query) || 
               product.includes(query) || 
               notes.includes(query) || 
               stage.includes(query) || 
               repName.includes(query);
      });
    }

    return filtered;
  };

  const filteredLeads = activeTab === 'DASHBOARD' ? [] : getFilteredList(activeTab);
  const { Icon: BadgeIcon, badge, color: themeColor, rgb: themeRgb } = PIPELINE_TABS[activeTab];

  const handleOverviewExport = async format => {
    setExportingReport(format);
    setExportFeedback(null);
    try {
      const sortedLeads = [...mappedLeads].sort((a, b) => b.value - a.value);
      const leadStatus = lead => lead.isWon ? 'Won'
        : lead.isLost ? 'Lost'
        : lead.isHot ? 'Hot'
        : lead.isWarm ? 'Warm'
        : 'Other';
      const pipelineRows = sortedLeads.map(lead => [
        lead.company,
        lead.owner,
        leadStatus(lead) + (lead.isClosingNextMonth ? ' · Closing next month' : ''),
        formatValue(lead.value),
        lead.contactName,
        lead.product || lead.momData?.pitch_details?.product || '',
        lead.expectedCloseDate || 'No date',
        lead.stage || 'STAGE_UNASSIGNED'
      ]);
      const detailRows = sortedLeads.map(lead => [
        lead.company,
        lead.owner,
        lead.leadSource || lead.leadData?.leadSource || '',
        lead.email || lead.customerData?.email || '',
        lead.phone || lead.customerData?.phone || '',
        lead.notes || lead.momData?.notes || ''
      ]);
      const sections = [
        {
          title: 'Pipeline summary',
          headers: ['Metric', 'Value', 'Details'],
          rows: [
            ['Reporting period', getMonthYearDisplayName(selectedDate), ''],
            ['Representative filter', selectedRep, ''],
            ['Grand total pipeline', formatValue(summary.grandTotal), `${summary.count} deals`],
            ['Hot pipeline', formatValue(summary.hotTotal), `${hotLeads.length} leads`],
            ['Warm pipeline', formatValue(summary.warmTotal), `${warmLeads.length} leads`],
            ['Won pipeline', formatValue(summary.wonTotal), `${summary.wonCount} leads`],
            ['Lost pipeline', formatValue(summary.lostTotal), `${summary.lostCount} leads`],
            ['Deals target', `${targetMetrics.actualDeals} / ${targetMetrics.targetDeals}`, `${targetMetrics.dealsPct}%`],
            ['Valuation target', `${formatValue(targetMetrics.actualValue)} / ${formatValue(targetMetrics.targetValue)}`, `${targetMetrics.valuePct}%`],
            ['Selected representative pipeline', formatValue(currentOwnerData?.totalValue ?? 0), `${currentOwnerData?.totalDeals ?? 0} deals`],
            ['Largest opportunity', currentOwnerData?.largestCompany || 'None', formatValue(currentOwnerData?.largestValue ?? 0)]
          ]
        },
        {
          title: 'Representative overview',
          headers: ['Sales representative', 'Role', 'Deals owned', 'Total value'],
          rows: ownershipSummary.map(rep => [
            rep.owner,
            getUserRole(rep.owner) || 'Unknown',
            rep.totalDeals,
            formatValue(rep.totalValue)
          ])
        },
        {
          title: 'Representative pipeline breakdown',
          headers: ['Sales representative', 'Hot leads', 'Hot value', 'Warm leads', 'Warm value', 'Won leads', 'Won value', 'Lost leads', 'Lost value'],
          rows: ownershipSummary.map(rep => [
            rep.owner,
            rep.hotDeals,
            formatValue(rep.hotValue),
            rep.warmDeals,
            formatValue(rep.warmValue),
            rep.wonDeals,
            formatValue(rep.wonValue),
            rep.lostDeals,
            formatValue(rep.lostValue)
          ])
        },
        {
          title: 'Weekly pipeline trend',
          headers: ['Week', 'Hot pipeline', 'Warm pipeline', 'Combined pipeline'],
          rows: weeklyMetrics.map(week => [
            week.name,
            formatValue(week.hot),
            formatValue(week.warm),
            formatValue(week.hot + week.warm)
          ])
        },
        {
          title: 'Six-month pipeline growth',
          headers: ['Month', 'Pipeline value', 'Cumulative value'],
          rows: lastSixMonthsCumulative.map(month => [
            month.date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
            formatValue(month.value),
            formatValue(month.cumulativeValue)
          ])
        },
        {
          title: 'Pipeline leads',
          headers: ['Company', 'Sales representative', 'Status', 'Value', 'Contact', 'Product', 'Expected close', 'Stage'],
          rows: pipelineRows
        },
        {
          title: 'Lead contacts and notes',
          headers: ['Company', 'Sales representative', 'Lead source', 'Email', 'Phone', 'Notes'],
          rows: detailRows
        }
      ];
      const filename = 'leads-pipeline-report-' + getYearMonthString(selectedDate);
      const subtitle = `Reporting period: ${getMonthYearDisplayName(selectedDate)} · Representative: ${selectedRep}`;

      if (format === 'pdf') {
        await downloadReportPdf(filename, 'Leads Pipeline Dashboard', subtitle, sections);
      } else {
        downloadWorkbookXlsx(filename, sections.map(section => ({
          name: section.title,
          rows: [section.headers, ...section.rows]
        })));
      }
      setExportFeedback({ message: `${format.toUpperCase()} report download started.`, isError: false });
    } catch (exportError) {
      console.error(`Leads pipeline ${format.toUpperCase()} export failed:`, exportError);
      setExportFeedback({ message: `${format.toUpperCase()} export failed. Try again.`, isError: true });
    } finally {
      setExportingReport('');
    }
  };

  return (
    <div className="animate-fade flex flex-col gap-6" style={{ width: '100%' }}>
      
      {/* Top Header Row with Month selection */}
      <div className="flex justify-between items-center header-actions flex-wrap gap-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '16px' }}>
        <div>
          <h1 className="title-gradient" style={{ fontSize: '28px', fontWeight: '700', letterSpacing: '-0.02em' }}>Leads Pipeline Dashboard</h1>
          <p className="text-muted" style={{ marginTop: '2px', fontSize: '14px' }}>Analyze sales team metrics, individual performance, and pipelines.</p>
        </div>

        {/* Action and Date pickers */}
        <div className="flex items-center gap-3">
          <button className="btn btn-secondary" style={{ padding: '10px' }} onClick={loadDashboardData} title="Refresh metrics">
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
          </button>
          
          <div className={`relative ${isCalendarOpen ? 'z-[100]' : 'z-20'}`} ref={calendarModalRef}>
            <div className="date-picker-group" style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.1)', overflow: 'hidden' }}>
              <button 
                className="btn btn-secondary" 
                style={{ padding: '9px 12px', border: 'none', background: 'transparent', cursor: 'pointer' }} 
                onClick={handlePrevMonth}
                title="Previous Month"
              >
                <ChevronLeft size={16} />
              </button>
              
              <button
                onClick={() => setIsCalendarOpen((prev) => !prev)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'transparent',
                  border: 'none',
                  color: '#fff',
                  padding: '6px 12px',
                  fontSize: '14px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
                title="Open Calendar Month Picker Modal"
              >
                <Calendar size={15} style={{ color: '#60a5fa' }} />
                <span>{getYearMonthString(selectedDate)}</span>
                <ChevronDown size={14} style={{ color: '#94a3b8', transform: isCalendarOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
              </button>

              <button 
                className="btn btn-secondary" 
                style={{ padding: '9px 12px', border: 'none', background: 'transparent', cursor: 'pointer' }} 
                onClick={handleNextMonth}
                title="Next Month"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Hidden native input for OS calendar picker fallback */}
            <input 
              ref={monthInputRef}
              type="month"
              style={{ position: 'absolute', opacity: 0, width: 0, height: 0, pointerEvents: 'none' }}
              value={getYearMonthString(selectedDate)}
              onChange={(e) => {
                const [y, m] = e.target.value.split('-');
                if (y && m) {
                  setSelectedDate(new Date(parseInt(y), parseInt(m) - 1, 1));
                  setIsCalendarOpen(false);
                }
              }}
            />

            {/* CALENDAR MONTH PICKER MODAL POPUP */}
            {isCalendarOpen && (
              <div 
                style={{
                  position: 'absolute',
                  right: 0,
                  top: '100%',
                  marginTop: '8px',
                  width: '320px',
                  backgroundColor: '#0a101f',
                  border: '1px solid rgba(59, 130, 246, 0.4)',
                  borderRadius: '16px',
                  boxShadow: '0 25px 60px rgba(0, 0, 0, 0.95), 0 0 25px rgba(59, 130, 246, 0.2)',
                  padding: '16px',
                  zIndex: 9999
                }}
              >
                {/* Modal Header */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                    <Calendar size={16} style={{ color: '#60a5fa' }} />
                    <span style={{ fontSize: '12px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#e2e8f0' }}>Select Period</span>
                  </div>
                  <button
                    onClick={() => {
                      const now = new Date();
                      setSelectedDate(new Date(now.getFullYear(), now.getMonth(), 1));
                      setPickerYear(now.getFullYear());
                      setIsCalendarOpen(false);
                    }}
                    style={{
                      fontSize: '11px',
                      fontWeight: '600',
                      color: '#60a5fa',
                      background: 'rgba(59, 130, 246, 0.12)',
                      border: '1px solid rgba(59, 130, 246, 0.25)',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    Current Month
                  </button>
                </div>

                {/* Year Navigation Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '12px 0', padding: '0 4px' }}>
                  <button
                    onClick={() => setPickerYear(prev => prev - 1)}
                    style={{ background: 'transparent', border: 'none', color: '#94a3b8', padding: '6px', cursor: 'pointer', borderRadius: '8px' }}
                    title="Previous Year"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span style={{ fontSize: '16px', fontWeight: '800', color: '#fff', letterSpacing: '0.03em' }}>{pickerYear}</span>
                  <button
                    onClick={() => setPickerYear(prev => prev + 1)}
                    style={{ background: 'transparent', border: 'none', color: '#94a3b8', padding: '6px', cursor: 'pointer', borderRadius: '8px' }}
                    title="Next Year"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                {/* 12 Months Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px', margin: '12px 0' }}>
                  {MONTHS_LIST.map((m) => {
                    const isSelected = selectedDate.getFullYear() === pickerYear && selectedDate.getMonth() === m.index;
                    const isCurrentRealMonth = new Date().getFullYear() === pickerYear && new Date().getMonth() === m.index;

                    return (
                      <button
                        key={m.short}
                        onClick={() => {
                          setSelectedDate(new Date(pickerYear, m.index, 1));
                          setIsCalendarOpen(false);
                        }}
                        style={{
                          padding: '8px 4px',
                          borderRadius: '10px',
                          fontSize: '12px',
                          fontWeight: '600',
                          cursor: 'pointer',
                          position: 'relative',
                          transition: 'all 0.2s',
                          background: isSelected 
                            ? 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)' 
                            : 'rgba(15, 23, 42, 0.6)',
                          color: isSelected ? '#ffffff' : '#cbd5e1',
                          border: isSelected ? '1px solid #60a5fa' : '1px solid rgba(255,255,255,0.05)',
                          boxShadow: isSelected ? '0 4px 12px rgba(37, 99, 235, 0.4)' : 'none'
                        }}
                      >
                        {m.short}
                        {isCurrentRealMonth && !isSelected && (
                          <span 
                            style={{
                              position: 'absolute',
                              top: '4px',
                              right: '4px',
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              backgroundColor: '#34d399'
                            }} 
                            title="Current Month" 
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Presets Footer */}
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    onClick={() => {
                      const d = new Date();
                      d.setMonth(d.getMonth() - 1);
                      setSelectedDate(new Date(d.getFullYear(), d.getMonth(), 1));
                      setIsCalendarOpen(false);
                    }}
                    style={{
                      flex: 1,
                      fontSize: '11px',
                      fontWeight: '500',
                      color: '#94a3b8',
                      background: 'rgba(15, 23, 42, 0.4)',
                      border: '1px solid rgba(255,255,255,0.05)',
                      padding: '6px 4px',
                      borderRadius: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    Last Month
                  </button>
                  <button
                    onClick={() => {
                      const now = new Date();
                      setSelectedDate(new Date(now.getFullYear(), now.getMonth(), 1));
                      setIsCalendarOpen(false);
                    }}
                    style={{
                      flex: 1,
                      fontSize: '11px',
                      fontWeight: '500',
                      color: '#94a3b8',
                      background: 'rgba(15, 23, 42, 0.4)',
                      border: '1px solid rgba(255,255,255,0.05)',
                      padding: '6px 4px',
                      borderRadius: '8px',
                      cursor: 'pointer'
                    }}
                  >
                    This Month
                  </button>
                  <button
                    onClick={() => {
                      if (monthInputRef.current?.showPicker) {
                        monthInputRef.current.showPicker();
                      }
                    }}
                    style={{
                      fontSize: '11px',
                      fontWeight: '600',
                      color: '#60a5fa',
                      background: 'rgba(59, 130, 246, 0.12)',
                      border: '1px solid rgba(59, 130, 246, 0.25)',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      cursor: 'pointer'
                    }}
                    title="Open Native OS Month Picker"
                  >
                    Native
                  </button>
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary inline-flex items-center gap-2"
            style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}
            disabled={isLoading || Boolean(error) || Boolean(exportingReport)}
            onClick={() => handleOverviewExport('pdf')}
          >
            <Download size={15} aria-hidden="true" />
            {exportingReport === 'pdf' ? 'Preparing PDF…' : 'Export PDF'}
          </button>
          <button
            type="button"
            className="btn btn-secondary inline-flex items-center gap-2"
            style={{ padding: '9px 12px', whiteSpace: 'nowrap' }}
            disabled={isLoading || Boolean(error) || Boolean(exportingReport)}
            onClick={() => handleOverviewExport('xlsx')}
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            {exportingReport === 'xlsx' ? 'Preparing Excel…' : 'Export Excel'}
          </button>
        </div>
      </div>

      {exportFeedback && (
        <p role={exportFeedback.isError ? 'alert' : 'status'}
          className={`text-right text-xs ${exportFeedback.isError ? 'text-rose-400' : 'text-emerald-400'}`}>
          {exportFeedback.message}
        </p>
      )}

      {isLoading ? (
        <div className="flex justify-center items-center flex-col gap-4" style={{ height: '400px' }}>
          <div className="animate-spin" style={{ width: '40px', height: '40px', border: '3px solid rgba(255,255,255,0.05)', borderTopColor: 'var(--primary)', borderRadius: '50%' }} />
          <p className="text-muted">Loading metrics and pipeline data...</p>
        </div>
      ) : error ? (
        <div className="glass-panel" style={{ padding: '32px', textAlign: 'center', borderColor: 'var(--danger)' }}>
          <AlertCircle size={48} color="var(--danger)" style={{ margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '18px', marginBottom: '8px' }}>Failed to retrieve pipeline data</h3>
          <p className="text-muted" style={{ marginBottom: '16px' }}>{error}</p>
          <button className="btn" onClick={loadDashboardData}>Retry Fetch</button>
        </div>
      ) : (
        <>
          {/* Metrics Card Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* Grand Total Pipeline Card */}
            <div className="glass-panel flex justify-between items-center" style={{ 
              padding: '24px', 
              background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1) 0%, rgba(29, 78, 216, 0.15) 100%)',
              borderColor: 'rgba(59, 130, 246, 0.25)',
              transition: 'all 0.3s ease',
              boxShadow: '0 4px 20px rgba(59, 130, 246, 0.05)'
            }}>
              <div>
                <p className="text-muted" style={{ fontSize: '13px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Grand Total Pipeline</p>
                <h2 style={{ fontSize: '28px', fontWeight: '800', marginTop: '6px', color: '#60a5fa' }}>
                  <RunningNumber value={summary.grandTotal} formatter={formatValue} />
                </h2>
                <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>Value of all active leads</p>
              </div>
              <div style={{ background: 'rgba(59, 130, 246, 0.2)', padding: '12px', borderRadius: '12px' }}>
                <TrendingUp size={24} color="#60a5fa" />
              </div>
            </div>

            {/* Hot Pipeline Value Card */}
            <div className="glass-panel flex justify-between items-center" style={{ 
              padding: '24px', 
              background: 'linear-gradient(135deg, rgba(244, 63, 94, 0.1) 0%, rgba(190, 24, 74, 0.15) 100%)',
              borderColor: 'rgba(244, 63, 94, 0.25)',
              transition: 'all 0.3s ease',
              boxShadow: '0 4px 20px rgba(244, 63, 94, 0.05)'
            }}>
              <div>
                <p className="text-muted" style={{ fontSize: '13px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Hot Pipeline</p>
                <h2 style={{ fontSize: '28px', fontWeight: '800', marginTop: '6px', color: '#f43f5e' }}>
                  <RunningNumber value={summary.hotTotal} formatter={formatValue} />
                </h2>
                <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>High temperature pipeline</p>
              </div>
              <div style={{ background: 'rgba(244, 63, 94, 0.2)', padding: '12px', borderRadius: '12px' }}>
                <Flame size={24} color="#f43f5e" />
              </div>
            </div>

            {/* Warm Pipeline Value Card */}
            <div className="glass-panel flex justify-between items-center" style={{ 
              padding: '24px', 
              background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(180, 83, 9, 0.15) 100%)',
              borderColor: 'rgba(245, 158, 11, 0.25)',
              transition: 'all 0.3s ease',
              boxShadow: '0 4px 20px rgba(245, 158, 11, 0.05)'
            }}>
              <div>
                <p className="text-muted" style={{ fontSize: '13px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Warm Pipeline</p>
                <h2 style={{ fontSize: '28px', fontWeight: '800', marginTop: '6px', color: '#fbbf24' }}>
                  <RunningNumber value={summary.warmTotal} formatter={formatValue} />
                </h2>
                <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>Medium priority deals</p>
              </div>
              <div style={{ background: 'rgba(245, 158, 11, 0.2)', padding: '12px', borderRadius: '12px' }}>
                <Sun size={24} color="#fbbf24" />
              </div>
            </div>

            {/* Total Deals Card */}
            <div className="glass-panel flex justify-between items-center" style={{ 
              padding: '24px', 
              background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.5) 0%, rgba(15, 23, 42, 0.6) 100%)',
              borderColor: 'rgba(255, 255, 255, 0.1)',
              transition: 'all 0.3s ease',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.15)'
            }}>
              <div>
                <p className="text-muted" style={{ fontSize: '13px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Deals Count</p>
                <h2 style={{ fontSize: '28px', fontWeight: '800', marginTop: '6px', color: '#e2e8f0' }}>
                  <RunningNumber value={summary.count} />
                </h2>
                <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>Active deals count</p>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.05)', padding: '12px', borderRadius: '12px' }}>
                <Briefcase size={24} color="#94a3b8" />
              </div>
            </div>

          </div>

          {/* Tab Menu Header */}
          <div className="flex flex-wrap gap-x-6 gap-y-2 mb-2 border-b border-white/10 pb-px" style={{ position: 'relative' }}>
            {Object.entries(PIPELINE_TABS).map(([tab, { label, Icon }]) => (
              <button
                key={tab}
                className="pb-3 font-semibold text-[15px] transition-all relative"
                style={{ 
                  background: 'none', 
                  border: 'none', 
                  cursor: 'pointer',
                  color: activeTab === tab ? (
                    tab === 'WON' ? '#10b981' : tab === 'LOST' ? '#ef4444' : '#60a5fa'
                  ) : '#94a3b8',
                  paddingLeft: 0,
                  paddingRight: 0
                }}
                onClick={() => setActiveTab(tab)}
              >
                <span className="flex items-center gap-2">
                  <Icon size={16} color={tab === 'WON' ? '#10b981' : tab === 'LOST' ? '#ef4444' : undefined} />
                  {label}
                </span>
                {activeTab === tab && (
                  <div 
                    className="absolute bottom-0 left-0 right-0 h-[2px]" 
                    style={{
                      backgroundColor: tab === 'WON' ? '#10b981' : tab === 'LOST' ? '#ef4444' : '#3b82f6',
                      boxShadow: `0 0 8px ${tab === 'WON' ? 'rgba(16,185,129,0.8)' : tab === 'LOST' ? 'rgba(239,68,68,0.8)' : 'rgba(59,130,246,0.8)'}`
                    }}
                  />
                )}
              </button>
            ))}
          </div>

          {/* Tab Render Area */}

          {activeTab === 'DASHBOARD' && (
            <div className="flex flex-col gap-6">
              
              {/* Representative Horizontal Chip Strip */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-muted" style={{ fontSize: '13px', fontWeight: '600' }}>Filter Overview By Representative:</p>
                  
                  {/* Role Category Toggle Pills with Interactive Dropdown */}
                  <div className={`relative ${isRoleDropdownOpen ? 'z-50' : 'z-10'}`} ref={roleDropdownRef}>
                    <div className="flex items-center gap-1.5 bg-slate-900/60 p-1 rounded-xl border border-white/5">
                      <button
                        onClick={() => handlePillClick('ALL')}
                        className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                          selectedRoleFilter === 'ALL'
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span>All Roles</span>
                        <ChevronDown className={`h-3 w-3 transition-transform ${selectedRoleFilter === 'ALL' && isRoleDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                      <button
                        onClick={() => handlePillClick('SALES_MANAGER')}
                        className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                          selectedRoleFilter === 'SALES_MANAGER'
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/20'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span>Sales Managers ({salesManagerRepsList.length})</span>
                        <ChevronDown className={`h-3 w-3 transition-transform ${selectedRoleFilter === 'SALES_MANAGER' && isRoleDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                      <button
                        onClick={() => handlePillClick('OUTSIDER')}
                        className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-lg transition-all ${
                          selectedRoleFilter === 'OUTSIDER'
                            ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                      >
                        <span>Outsiders ({outsiderRepsList.length})</span>
                        <ChevronDown className={`h-3 w-3 transition-transform ${selectedRoleFilter === 'OUTSIDER' && isRoleDropdownOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    {/* Dropdown Popover Panel */}
                    {isRoleDropdownOpen && (
                      <div className="absolute right-0 top-full mt-2 z-[9999] w-72 md:w-80 rounded-2xl bg-[#0c1427] border border-white/15 shadow-2xl p-3.5 backdrop-blur-2xl animate-fade">
                        {/* Header */}
                        <div className="flex items-center justify-between mb-2 pb-2 border-b border-white/5 px-1">
                          <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-blue-400" />
                            {selectedRoleFilter === 'SALES_MANAGER'
                              ? `Sales Managers (${salesManagerRepsList.length})`
                              : selectedRoleFilter === 'OUTSIDER'
                              ? `Outsiders (${outsiderRepsList.length})`
                              : 'All Representatives'}
                          </span>
                          <button
                            onClick={() => setIsRoleDropdownOpen(false)}
                            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Quick Search */}
                        <div className="relative mb-2">
                          <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                          <input
                            type="text"
                            placeholder="Filter by name..."
                            value={roleSearchQuery}
                            onChange={(e) => setRoleSearchQuery(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900/80 border border-white/10 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                          />
                        </div>

                        {/* Representative List */}
                        <div className="max-h-60 overflow-y-auto hide-scrollbar flex flex-col gap-1.5 pr-1">
                          {filteredDropdownList.length === 0 ? (
                            <div className="py-6 text-center text-xs text-slate-500">No matching representatives found.</div>
                          ) : (
                            filteredDropdownList.map((m) => {
                              const isSelected = selectedRep === m.name;
                              return (
                                <button
                                  key={m.name}
                                  onClick={() => {
                                    setSelectedRep(m.name);
                                    setIsRoleDropdownOpen(false);
                                  }}
                                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-left transition-all ${
                                    isSelected
                                      ? 'bg-blue-600/20 border-blue-500/50 text-white font-semibold'
                                      : 'bg-slate-900/40 border-white/5 text-slate-300 hover:bg-white/5 hover:border-white/10'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5">
                                    <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                                      m.role === 'Outsider'
                                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                        : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                    }`}>
                                      {m.name.charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                      <div className="text-xs font-semibold text-slate-100">{m.name}</div>
                                      {m.role && (
                                        <span className={`text-[10px] font-bold ${m.role === 'Outsider' ? 'text-purple-400' : 'text-blue-400'}`}>
                                          {m.role}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  {isSelected && <CheckCircle2 className="h-4 w-4 text-blue-400 shrink-0" />}
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="timeline-strip hide-scrollbar" style={{ padding: '4px 0 10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  {SALES_REPS.map((repName) => {
                    const isActive = selectedRep === repName;
                    const hasActiveDeals = repName === 'All Team Members' 
                      ? mappedLeads.length > 0 
                      : ownershipSummary.some(o => o.owner === repName && o.totalDeals > 0);
                    const role = getUserRole(repName);

                    return (
                      <button
                        key={repName}
                        onClick={() => setSelectedRep(repName)}
                        style={{
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '8px 16px',
                          borderRadius: '30px',
                          border: '1px solid',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontWeight: '600',
                          transition: 'all 0.2s',
                          background: isActive ? 'var(--primary)' : 'rgba(255,255,255,0.03)',
                          borderColor: isActive ? 'var(--primary-hover)' : 'rgba(255,255,255,0.08)',
                          color: '#fff',
                          opacity: hasActiveDeals ? 1 : 0.6,
                          boxShadow: isActive ? '0 4px 12px rgba(59, 130, 246, 0.3)' : 'none'
                        }}
                      >
                        <div style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: hasActiveDeals ? '#10b981' : '#64748b'
                        }} />
                        <span>{repName}</span>
                        {role && (
                          <span style={{
                            fontSize: '10px',
                            fontWeight: '700',
                            padding: '2px 7px',
                            borderRadius: '10px',
                            background: role === 'Outsider' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(56, 189, 248, 0.15)',
                            color: role === 'Outsider' ? '#c084fc' : '#38bdf8',
                            border: role === 'Outsider' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(56, 189, 248, 0.3)',
                            marginLeft: '2px'
                          }}>
                            {role}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Representative Performance Context Section */}
              {currentOwnerData ? (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-2" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '8px', marginBottom: '4px' }}>
                    <User size={18} className="text-blue-400" />
                    <h3 style={{ fontSize: '18px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span>{selectedRep === 'All Team Members' ? 'Team Performance Overview' : `${selectedRep}'s Performance`}</span>
                      {selectedRep !== 'All Team Members' && getUserRole(selectedRep) && (
                        <span style={{
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '3px 10px',
                          borderRadius: '12px',
                          background: getUserRole(selectedRep) === 'Outsider' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(56, 189, 248, 0.15)',
                          color: getUserRole(selectedRep) === 'Outsider' ? '#c084fc' : '#38bdf8',
                          border: getUserRole(selectedRep) === 'Outsider' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(56, 189, 248, 0.3)'
                        }}>
                          {getUserRole(selectedRep)}
                        </span>
                      )}
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {/* Sub-card 1: Total Value */}
                    <div className="glass-panel flex justify-between items-center" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
                      <div>
                        <p className="text-muted" style={{ fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Contribution Value</p>
                        <h3 style={{ fontSize: '22px', fontWeight: '800', marginTop: '6px', color: '#60a5fa' }}>
                          <RunningNumber value={currentOwnerData.totalValue} formatter={formatValue} />
                        </h3>
                      </div>
                    </div>

                    {/* Sub-card 2: Total Deals */}
                    <div className="glass-panel flex justify-between items-center" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
                      <div>
                        <p className="text-muted" style={{ fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Active Pipelines</p>
                        <h3 style={{ fontSize: '22px', fontWeight: '800', marginTop: '6px', color: '#e2e8f0' }}>
                          <RunningNumber value={currentOwnerData.totalDeals} /> {currentOwnerData.totalDeals === 1 ? 'Deal' : 'Deals'}
                        </h3>
                      </div>
                    </div>

                    {/* Sub-card 3: Hot Value + Count Badge */}
                    <div className="glass-panel flex justify-between items-center" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
                      <div>
                        <p className="text-muted" style={{ fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Hot Pipeline</p>
                        <h3 style={{ fontSize: '22px', fontWeight: '800', marginTop: '6px', color: '#f43f5e' }}>
                          <RunningNumber value={currentOwnerData.hotValue} formatter={formatValue} />
                        </h3>
                      </div>
                      <span style={{
                        background: 'rgba(244, 63, 94, 0.15)',
                        color: '#f43f5e',
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '4px 8px',
                        borderRadius: '6px'
                      }}>
                        <RunningNumber value={currentOwnerData.hotDeals} /> Hot
                      </span>
                    </div>

                    {/* Sub-card 4: Warm Value + Count Badge */}
                    <div className="glass-panel flex justify-between items-center" style={{ padding: '20px', background: 'rgba(255, 255, 255, 0.02)' }}>
                      <div>
                        <p className="text-muted" style={{ fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Warm Pipeline</p>
                        <h3 style={{ fontSize: '22px', fontWeight: '800', marginTop: '6px', color: '#fbbf24' }}>
                          <RunningNumber value={currentOwnerData.warmValue} formatter={formatValue} />
                        </h3>
                      </div>
                      <span style={{
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#fbbf24',
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '4px 8px',
                        borderRadius: '6px'
                      }}>
                        <RunningNumber value={currentOwnerData.warmDeals} /> Warm
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                selectedRep !== 'All Team Members' && (
                  <div className="glass-panel flex-col items-center justify-center text-center py-12" style={{ padding: '24px', height: '100%', minHeight: '180px', display: 'flex' }}>
                    <User size={36} color="var(--primary)" style={{ marginBottom: '12px', opacity: 0.6 }} />
                    <h4 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px' }}>No Active Performance Records</h4>
                    <p className="text-muted" style={{ fontSize: '14px', maxWidth: '380px' }}>
                      <strong>{selectedRep}</strong> does not have any active leads expected to close in the selected month.
                    </p>
                    <button className="btn btn-secondary mt-4" onClick={() => setSelectedRep('All Team Members')}>
                      Return to Team View
                    </button>
                  </div>
                )
              )}

              {/* Sales Analytics & Insights Graphs Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" style={{ marginTop: '16px', marginBottom: '16px' }}>
                {renderPipelineActivityTrends()}
                {renderWeeklyValueDistribution()}
                {renderCumulativePipelineGrowth()}
                {renderRealityVsTarget()}
              </div>

              {/* Highlight Dashboard Metrics Content (Largest Account + Team Table) */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start" style={{ marginTop: '8px' }}>
                
                {/* Largest Account Opportunity Highlight Card */}
                <div className="lg:col-span-1">
                  {currentOwnerData && currentOwnerData.largestCompany ? (
                    <div className="glass-panel" style={{ 
                      padding: '24px', 
                      background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.8) 0%, rgba(15, 23, 42, 0.9) 100%)',
                      borderColor: 'rgba(255, 255, 255, 0.08)',
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      minHeight: '280px'
                    }}>
                      <div>
                        <div className="flex items-center gap-2 mb-4">
                          <Sparkles size={16} color="#fbbf24" />
                          <span className="text-muted" style={{ fontSize: '13px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Largest Account Opportunity</span>
                        </div>
                        
                        <div className="flex-col gap-4">
                          <div>
                            <h3 style={{ fontSize: '20px', fontWeight: '700', color: '#fff', marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                              {currentOwnerData.largestCompany}
                            </h3>
                            {currentOwnerData.largestOpportunity?.isClosingNextMonth && <ClosingNextMonthTag />}
                            {currentOwnerData.largestOpportunity?.product && (
                              <p style={{ fontSize: '13px', color: '#60a5fa', fontWeight: '600' }}>Product: {currentOwnerData.largestOpportunity.product}</p>
                            )}
                          </div>

                          <div style={{ marginTop: '16px' }}>
                            <p className="text-muted" style={{ fontSize: '11px', textTransform: 'uppercase' }}>Opportunity Valuation</p>
                            <h2 style={{ fontSize: '32px', fontWeight: '800', color: '#fbbf24', marginTop: '2px', display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                              <RunningNumber value={currentOwnerData.largestValue} formatter={formatValue} />
                              <span style={{ fontSize: '12px', fontWeight: 'normal', color: 'rgba(255,255,255,0.4)' }}>value</span>
                            </h2>
                          </div>
                        </div>
                      </div>

                      <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '16px', marginTop: '16px' }}>
                        <div className="flex justify-between items-center text-[12px] text-muted">
                          <span>Owner: <strong style={{ color: '#fff' }}>{selectedRep === 'All Team Members' && currentOwnerData.largestOpportunity ? currentOwnerData.largestOpportunity.owner : selectedRep}</strong></span>
                          <span>Stage: <strong style={{ color: '#10b981' }}>{currentOwnerData.largestOpportunity?.stage || 'NEW'}</strong></span>
                        </div>
                        {currentOwnerData.largestOpportunity?.contactName && (
                          <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)', marginTop: '6px' }}>Client: {currentOwnerData.largestOpportunity.contactName}</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="glass-panel flex-col items-center justify-center text-center py-12" style={{ padding: '24px', minHeight: '280px', display: 'flex' }}>
                      <Briefcase size={32} className="text-muted" style={{ opacity: 0.3, marginBottom: '12px' }} />
                      <p className="text-muted" style={{ fontSize: '14px' }}>No active opportunities listed for this month.</p>
                    </div>
                  )}
                </div>

                {/* Team Comparison Matrix - visible when selectedRep is All Team Members */}
                <div className="lg:col-span-2">
                  {selectedRep === 'All Team Members' ? (
                    <div className="glass-panel" style={{ overflow: 'hidden' }}>
                      <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.05)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h3 style={{ fontSize: '16px', fontWeight: '700' }}>Sales Representatives Leaderboard</h3>
                        <span className="text-muted" style={{ fontSize: '12px' }}>Total team value comparison</span>
                      </div>
                      
                      <div className="responsive-table-wrapper">
                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                          <thead>
                            <tr style={{ background: 'rgba(0,0,0,0.15)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                              <th style={{ padding: '14px 24px', fontSize: '13px', fontWeight: '600', color: '#94a3b8' }}>Sales Representative</th>
                              <th style={{ padding: '14px 24px', fontSize: '13px', fontWeight: '600', color: '#94a3b8', textAlign: 'center' }}>Role</th>
                              <th style={{ padding: '14px 24px', fontSize: '13px', fontWeight: '600', color: '#94a3b8', textAlign: 'center' }}>Deals Owned</th>
                              <th style={{ padding: '14px 24px', fontSize: '13px', fontWeight: '600', color: '#94a3b8', textAlign: 'right' }}>Total Value</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ownershipSummary.length === 0 ? (
                              <tr>
                                <td colSpan="4" style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
                                  No team member has active leads this month.
                                </td>
                              </tr>
                            ) : (
                              ownershipSummary.map((rep, idx) => {
                                const role = getUserRole(rep.owner);
                                return (
                                  <tr 
                                    key={rep.owner} 
                                    style={{ 
                                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                                      background: idx === 0 ? 'rgba(59, 130, 246, 0.02)' : 'transparent',
                                      transition: 'background 0.2s ease'
                                    }}
                                    className="hover:bg-white/[0.02] cursor-pointer"
                                    onClick={() => setSelectedRep(rep.owner)}
                                  >
                                    <td style={{ padding: '14px 24px', fontSize: '14px', fontWeight: '600' }}>
                                      <div className="flex items-center gap-2">
                                        {idx === 0 && <Sparkles size={12} color="#fbbf24" />}
                                        <span>{rep.owner}</span>
                                      </div>
                                    </td>
                                    <td style={{ padding: '14px 24px', fontSize: '14px', textAlign: 'center' }}>
                                      {role && (
                                        <span style={{
                                          fontSize: '11px',
                                          fontWeight: '700',
                                          padding: '3px 10px',
                                          borderRadius: '12px',
                                          background: role === 'Outsider' ? 'rgba(168, 85, 247, 0.2)' : 'rgba(56, 189, 248, 0.15)',
                                          color: role === 'Outsider' ? '#c084fc' : '#38bdf8',
                                          border: role === 'Outsider' ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(56, 189, 248, 0.3)'
                                        }}>
                                          {role}
                                        </span>
                                      )}
                                    </td>
                                    <td style={{ padding: '14px 24px', fontSize: '14px', textAlign: 'center' }}><RunningNumber value={rep.totalDeals} /></td>
                                    <td style={{ padding: '14px 24px', fontSize: '14px', fontWeight: '700', color: '#60a5fa', textAlign: 'right' }}><RunningNumber value={rep.totalValue} formatter={formatValue} /></td>
                                  </tr>
                                );
                              })
                            )}

                            {/* Combined Row */}
                            {ownershipSummary.length > 0 && (
                              <tr style={{ background: 'rgba(0,0,0,0.3)', borderTop: '2px solid rgba(255,255,255,0.1)' }}>
                                <td colSpan="2" style={{ padding: '16px 24px', fontSize: '14px', fontWeight: '700' }}>Total Combined Summary</td>
                                <td style={{ padding: '16px 24px', fontSize: '14px', fontWeight: '700', textAlign: 'center' }}>
                                  <RunningNumber value={summary.count} />
                                </td>
                                <td style={{ padding: '16px 24px', fontSize: '15px', fontWeight: '800', color: '#fbbf24', textAlign: 'right' }}>
                                  <RunningNumber value={summary.grandTotal} formatter={formatValue} />
                                </td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    currentOwnerData && (
                      <div className="glass-panel flex-col items-center justify-center text-center py-12" style={{ padding: '24px', height: '100%', minHeight: '280px', display: 'flex' }}>
                        <User size={36} color="var(--primary)" style={{ marginBottom: '12px', opacity: 0.6 }} />
                        <h4 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '8px' }}>Individual Performance Mode</h4>
                        <p className="text-muted" style={{ fontSize: '14px', maxWidth: '380px' }}>
                          You have selected <strong>{selectedRep}</strong>. The upper summary cards demonstrate this representative's direct contribution.
                        </p>
                        <button className="btn btn-secondary mt-4" onClick={() => setSelectedRep('All Team Members')}>
                          Return to Team Matrix
                        </button>
                      </div>
                    )
                  )}
                </div>

              </div>

            </div>
          )}

          {activeTab !== 'DASHBOARD' && (
            <div className="flex flex-col gap-6">
              
              {/* Search & Chip Sub-Filter */}
              <div className="glass-panel" style={{ padding: '20px 24px' }}>
                <div className="flex justify-between items-center gap-4 flex-wrap">
                  
                  {/* Search input */}
                  <div style={{ position: 'relative', flex: 1, minWidth: '280px' }}>
                    <Search size={16} style={{ position: 'absolute', left: '14px', top: '13px', color: '#94a3b8' }} />
                    <input 
                      type="text" 
                      className="input-field" 
                      placeholder="Search company, client, product, rep, status or notes..." 
                      style={{ paddingLeft: '42px', fontSize: '14px', height: '42px' }}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  {/* Active Month Indicator */}
                  <div style={{ fontSize: '13px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Clock size={14} />
                    <span>Selected Period: <strong style={{ color: '#fff' }}>{getMonthYearDisplayName(selectedDate)}</strong></span>
                  </div>

                </div>

                {/* Sub-Filters Dropdown (Rep filtering inside lists) */}
                <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <label htmlFor="salesperson-select" className="text-muted" style={{ fontSize: '12px', fontWeight: '600' }}>Filter List by Sales Person:</label>
                  <div style={{ position: 'relative', height: '34px', maxWidth: '320px', width: '100%' }}>
                    <select
                      id="salesperson-select"
                      value={listRepFilter}
                      onChange={(e) => setListRepFilter(e.target.value)}
                      className="input-field"
                      style={{
                        appearance: 'none',
                        cursor: 'pointer',
                        paddingRight: '40px',
                        paddingLeft: '12px',
                        paddingTop: '4px',
                        paddingBottom: '4px',
                        fontSize: '13px',
                        height: '34px',
                        fontWeight: '600',
                        color: '#fff',
                        background: 'rgba(30, 41, 59, 0.6)',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        width: '100%'
                      }}
                    >
                      <option value="ALL" style={{ background: '#0f172a', color: '#fff' }}>All Sales People</option>
                      {salesPersonGroups.map(({ label, people }) => (
                        <optgroup key={label} label={label} style={{ background: '#0f172a', color: '#fff' }}>
                          {people.map(({ ownerId, owner }) => (
                            <option key={ownerId} value={ownerId}>{owner}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <div style={{
                      position: 'absolute',
                      right: '14px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      pointerEvents: 'none',
                      color: '#94a3b8',
                      display: 'flex',
                      alignItems: 'center'
                    }}>
                      <ChevronDown size={16} />
                    </div>
                  </div>
                </div>

              </div>

              {/* Leads flat list */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredLeads.length === 0 ? (
                  <div className="glass-panel col-span-2 flex-col items-center justify-center text-center py-16" style={{ padding: '24px' }}>
                    <AlertCircle size={40} className="text-muted" style={{ opacity: 0.4, marginBottom: '12px' }} />
                    <h4 style={{ fontSize: '16px', fontWeight: '600', marginBottom: '4px' }}>No matching leads found</h4>
                    <p className="text-muted" style={{ fontSize: '13px' }}>
                      Try expanding your search query, selecting another sales representative, or switching months.
                    </p>
                  </div>
                ) : (
                  filteredLeads.map((lead, idx) => {
                    const leadId = lead.id || `lead-${idx}`;
                    const isExpanded = !!expandedLeads[leadId];

                    return (
                      <div 
                        key={leadId}
                        className="glass-panel flex-col transition-all duration-300"
                        style={{
                          padding: '20px',
                          borderLeft: `4px solid ${themeColor}`,
                          background: 'rgba(30, 41, 59, 0.4)',
                          borderColor: isExpanded ? `rgba(${themeRgb}, 0.6)` : 'rgba(255, 255, 255, 0.08)',
                          boxShadow: isExpanded ? `0 8px 30px rgba(${themeRgb}, 0.08)` : 'none'
                        }}
                      >
                        {/* Lead Card Header */}
                        <div className="flex justify-between items-start gap-4">
                          <div>
                            <div className="flex flex-wrap gap-x-2">
                              {badge && (
                                <span
                                  className="mb-2 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold"
                                  style={{ background: `rgba(${themeRgb}, 0.15)`, color: themeColor }}
                                >
                                  <BadgeIcon size={10} aria-hidden="true" />
                                  {badge}
                                </span>
                              )}
                              {lead.isClosingNextMonth && <ClosingNextMonthTag />}
                            </div>
                            <h3 style={{ fontSize: '18px', fontWeight: '700', color: '#fff' }}>{lead.company || 'Unknown Company'}</h3>
                          </div>
                          
                          <div style={{ textAlign: 'right' }}>
                            <p className="text-muted" style={{ fontSize: '11px', textTransform: 'uppercase' }}>Valuation</p>
                            <span style={{ fontSize: '18px', fontWeight: '800', color: '#60a5fa' }}><RunningNumber value={lead.value} formatter={formatValue} /></span>
                          </div>
                        </div>

                        {/* Basic Info Body */}
                        <div className="grid grid-cols-2 gap-4" style={{ marginTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px' }}>
                          <div>
                            <p className="text-muted" style={{ fontSize: '11px' }}>Product</p>
                            <p style={{ fontSize: '13px', fontWeight: '600' }}>{lead.product || 'Unspecified'}</p>
                          </div>
                          <div>
                            <p className="text-muted" style={{ fontSize: '11px' }}>Client Contact</p>
                            <p style={{ fontSize: '13px', fontWeight: '600' }}>{lead.contactName || 'Unassigned'}</p>
                          </div>
                          <div>
                            <p className="text-muted" style={{ fontSize: '11px' }}>Sales Owner</p>
                            <span style={{ fontSize: '13px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <User size={12} color="#94a3b8" />
                              {lead.owner}
                            </span>
                          </div>
                          <div>
                            <p className="text-muted" style={{ fontSize: '11px' }}>Expected Close</p>
                            <p style={{ fontSize: '13px', fontWeight: '600' }}>
                              {lead.expectedCloseDate ? new Date(lead.expectedCloseDate).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'}
                            </p>
                          </div>
                        </div>

                        {/* Expanded Area toggler */}
                        <button
                          onClick={() => toggleLeadExpand(leadId)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            cursor: 'pointer',
                            color: '#94a3b8',
                            fontSize: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            marginTop: '16px',
                            padding: '4px 0',
                            alignSelf: 'flex-start',
                            fontWeight: '600'
                          }}
                          className="hover:text-white"
                        >
                          {isExpanded ? (
                            <>
                              <span>Collapse details</span>
                              <ChevronUp size={14} />
                            </>
                          ) : (
                            <>
                              <span>View logs & details</span>
                              <ChevronDown size={14} />
                            </>
                          )}
                        </button>

                        {/* Expandable Notes Drawer */}
                        {isExpanded && (
                          <div className="animate-fade" style={{ 
                            marginTop: '12px', 
                            paddingTop: '12px', 
                            borderTop: '1px solid rgba(255,255,255,0.05)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '10px'
                          }}>
                            <div>
                              <p className="text-muted" style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <FileText size={12} />
                                <span>Status Log & Deal Stage:</span>
                              </p>
                              <div className="flex gap-2 items-center" style={{ marginTop: '4px' }}>
                                <span style={{ 
                                  padding: '2px 8px', 
                                  borderRadius: '4px', 
                                  fontSize: '11px', 
                                  fontWeight: '600', 
                                  background: 'rgba(16, 185, 129, 0.15)', 
                                  color: '#10b981'
                                }}>
                                  {lead.stage || 'STAGE_UNASSIGNED'}
                                </span>
                                {lead.leadSource && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', fontSize: '11px', background: 'rgba(255,255,255,0.05)', color: '#94a3b8' }}>
                                    Source: {lead.leadSource}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div>
                              <p className="text-muted" style={{ fontSize: '11px' }}>Notes & Meeting Transcripts:</p>
                              <p style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: '1.5', whiteSpace: 'pre-line', background: 'rgba(0,0,0,0.2)', padding: '10px', borderRadius: '6px', marginTop: '4px' }}>
                                {lead.notes || 'No notes compiled for this lead yet.'}
                              </p>
                            </div>
                            
                            {(lead.email || lead.phone) && (
                              <div style={{ display: 'flex', gap: '16px', fontSize: '12px', color: 'rgba(255,255,255,0.5)' }}>
                                {lead.email && <span>Email: <strong style={{ color: '#fff' }}>{lead.email}</strong></span>}
                                {lead.phone && <span>Phone: <strong style={{ color: '#fff' }}>{lead.phone}</strong></span>}
                              </div>
                            )}
                          </div>
                        )}

                      </div>
                    );
                  })
                )}
              </div>

            </div>
          )}
        </>
      )}

    </div>
  );
}

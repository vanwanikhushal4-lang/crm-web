import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  CheckCircle,
  FileText,
  Paperclip,
  Phone,
  Mail,
  Clock,
  MapPin,
  Camera,
  Activity,
  PlusCircle,
  ChevronDown,
  ChevronUp,
  X,
  Loader,
  Upload,
  FileSpreadsheet,
  Download,
  Trash2,
  Pencil,
  CalendarSync
} from 'lucide-react';

import {
  getAllCustomersByUserId,
  saveCustomer,
  getAllMeetingLogs,
  getTaskLogs,
  getCalls,
  deleteCall,
  deleteMeetingLog,
  saveMeetingLog,
  updateMeetingLog,
  meetingCheckIn,
  saveOrUpdateTaskLog,
  deleteTaskLog,
  saveOrUpdateCall,
  importCallsExcel,
  exportCallsExcel,
  getAttachmentForMeetingLog,
  getAttachmentForMeeting,
  uploadMeetingAttachment,
  saveMoMDetailsOfCustomer,
  updatePlannedMeetingSchedule,
  getAllProducts,
  getAllMomDetailsByCurrentUser
} from '../../api/apiFunctions/Login/Login_api_function';
import { activityDate, buildMeetingActivities, buildProductNameLookup, getSavedMomFields } from '../common/meetingActivity';
import SavedMomDetails from '../common/SavedMomDetails';

const VIRTUAL_MEETING_LOCATION = 'Virtual';
const CALL_DATE_FORMAT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const emptyMeetingForm = {
  companyName: '',
  contactPersonName: '',
  locationName: '',
  startTime: '',
  endTime: '',
  isVirtual: false,
};
const meetingTimeInputClass = 'min-w-0 rounded-lg border border-white/10 bg-slate-900 px-2 py-2 text-sm text-slate-100 focus:border-blue-500 focus:outline-none';
const padTime = (value) => String(value).padStart(2, '0');

function activityList(response) {
  return [response, response?.data, response?.data?.data, response?.data?.content, response?.content].find(Array.isArray);
}

function getAttachmentMeetingIds(meeting) {
  const meetingId = meeting?.meetingId || meeting?.meeting_id || meeting?.plannedMeetingId ||
    meeting?.planned_meeting_id || meeting?.plannedMeetingsId || meeting?.planned_meetings_id ||
    meeting?.meeting?.id || meeting?.plannedMeeting?.id || meeting?.planned_meeting?.id ||
    meeting?.plannedMeetings?.id;
  const meetingLogId = meeting?.meetingLogId || meeting?.meeting_log_id || meeting?.logId || meeting?.log_id ||
    (!meetingId ? meeting?.id : undefined);
  return { meetingId, meetingLogId };
}

function getRescheduleMeetingId(meeting, activity) {
  const records = [meeting, ...(activity?.moms || []).map(({ mom }) => mom)];
  for (const record of records) {
    const meetingId = getAttachmentMeetingIds(record).meetingId;
    if (meetingId) return meetingId;
  }
  return null;
}

function formatDateTimeLocal(value) {
  const date = activityDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${padTime(date.getMonth() + 1)}-${padTime(date.getDate())}T${padTime(date.getHours())}:${padTime(date.getMinutes())}`;
}

function areSameMeeting(first, second) {
  if (first === second) return true;
  const firstIds = getAttachmentMeetingIds(first);
  const secondIds = getAttachmentMeetingIds(second);
  return Boolean(
    (firstIds.meetingId && firstIds.meetingId === secondIds.meetingId) ||
    (firstIds.meetingLogId && firstIds.meetingLogId === secondIds.meetingLogId)
  );
}

function MeetingActivityCard({ activity, productNames, onOpen, onEdit, onDelete, deletingMeetingId, statusUnavailable }) {
  const { meeting, company, contact, moms, isMomCompleted } = activity;
  const meetingLogId = meeting?.meetingLogId || meeting?.meeting_log_id || meeting?.logId || meeting?.log_id || meeting?.id;
  const startTime = activityDate(meeting?.startTime || meeting?.start_time);
  const location = meeting?.locationName || meeting?.location;
  const isDeleting = meetingLogId && deletingMeetingId === String(meetingLogId);

  return (
    <article className="rounded-xl border border-slate-700/70 bg-slate-900/55">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h4 className="break-words text-sm font-semibold text-slate-100">{company}</h4>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
            {contact && <span>{contact}</span>}
            {startTime && <span className="inline-flex items-center gap-1"><Clock size={13} />{startTime.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}</span>}
            {location && <span className="inline-flex items-center gap-1"><MapPin size={13} />{location}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isMomCompleted ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-300">
              <CheckCircle size={13} aria-hidden="true" /> MOM completed
            </span>
          ) : (
            <span className={`text-xs font-medium ${statusUnavailable ? 'text-slate-400' : 'text-amber-300'}`}>
              {statusUnavailable ? 'MOM status unavailable' : 'Pending MOM'}
            </span>
          )}
          {meeting && (
            <button type="button" onClick={() => onOpen(meeting)}
              className="rounded-lg border border-blue-400/25 px-2.5 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-500/15 focus-visible:outline-2 focus-visible:outline-blue-400">
              {isMomCompleted ? 'Meeting actions' : 'Log MOM / Check In'}
            </button>
          )}
          {meetingLogId && (
            <button type="button" onClick={() => onEdit(meeting)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-500/10 hover:text-blue-300 focus-visible:outline-2 focus-visible:outline-blue-400"
              title="Reschedule meeting" aria-label={`Reschedule meeting ${company}`}>
              <CalendarSync size={15} />
            </button>
          )}
          {meetingLogId && (
            <button type="button" onClick={event => onDelete(meeting, event)} disabled={isDeleting}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-50"
              title="Delete meeting log" aria-label={`Delete meeting ${company}`}>
              {isDeleting ? <Loader size={15} className="animate-spin" /> : <Trash2 size={15} />}
            </button>
          )}
        </div>
      </div>
      {moms.length > 0 && (
        <details className="border-t border-slate-700/70">
          <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold text-blue-300 hover:bg-slate-800/50 focus-visible:outline-2 focus-visible:outline-blue-400">
            {moms.length === 1 ? 'View MOM' : `View ${moms.length} MOMs`}
          </summary>
          <SavedMomDetails entries={moms} productNames={productNames} />
        </details>
      )}
    </article>
  );
}

function MeetingDateTimeField({ label, value, onChange }) {
  const [date, time = '09:00'] = value.split('T');
  const [hour24, minute] = time.split(':').map(Number);
  const hour = hour24 % 12 || 12;
  const period = hour24 >= 12 ? 'PM' : 'AM';

  const updateTime = (nextHour, nextMinute, nextPeriod) => {
    const nextHour24 = nextHour % 12 + (nextPeriod === 'PM' ? 12 : 0);
    onChange(`${date}T${padTime(nextHour24)}:${padTime(nextMinute)}`);
  };

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold text-slate-400">{label} Time</legend>
      <input
        type="date"
        aria-label={`${label} Date`}
        value={date}
        onChange={(e) => onChange(`${e.target.value}T${time}`)}
        className={`${meetingTimeInputClass} w-full`}
        style={{ colorScheme: 'dark' }}
        required
      />
      <div className="mt-2 grid grid-cols-3 gap-2">
        <select aria-label={`${label} Hour`} value={hour} onChange={(e) => updateTime(Number(e.target.value), minute, period)} className={meetingTimeInputClass}>
          {Array.from({ length: 12 }, (_, i) => i + 1).map(value => (
            <option key={value} value={value}>{padTime(value)}</option>
          ))}
        </select>
        <select aria-label={`${label} Minute`} value={minute} onChange={(e) => updateTime(hour, Number(e.target.value), period)} className={meetingTimeInputClass}>
          {Array.from({ length: 60 }, (_, i) => i).map(value => (
            <option key={value} value={value}>{padTime(value)}</option>
          ))}
        </select>
        <select aria-label={`${label} AM or PM`} value={period} onChange={(e) => updateTime(hour, minute, e.target.value)} className={meetingTimeInputClass}>
          <option value="AM">AM</option>
          <option value="PM">PM</option>
        </select>
      </div>
    </fieldset>
  );
}

export default function CalendarTab({ title = 'Activity' }) {
  const username = localStorage.getItem('userName') || localStorage.getItem('username') || 'Salesperson';
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('All'); // All, Meetings, Tasks, Calls
  const [isLoading, setIsLoading] = useState(false);

  const scrollContainerRef = useRef(null);
  const latestLoad = useRef(0);
  const latestAttachmentLoad = useRef(0);
  const callImportInputRef = useRef(null);

  const [selectedDate, setSelectedDate] = useState(new Date());

  const getLocalDatetimeString = (date, hours = 9) => {
    const localDate = new Date(date);
    localDate.setHours(hours, 0, 0, 0);
    const pad = (n) => String(n).padStart(2, '0');
    const yyyy = localDate.getFullYear();
    const MM = pad(localDate.getMonth() + 1);
    const dd = pad(localDate.getDate());
    const hh = pad(localDate.getHours());
    const mm = pad(localDate.getMinutes());
    return `${yyyy}-${MM}-${dd}T${hh}:${mm}`;
  };

  const getLocalDateString = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Scroll active date button into view when selected date changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      const activeEl = scrollContainerRef.current.querySelector('.active-day-btn');
      if (activeEl) {
        activeEl.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }
    }
  }, []);

  // Mouse drag-to-scroll handlers for desktop usability
  const handleMouseDown = (e) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.isDragging = true;
    container.startX = e.pageX - container.offsetLeft;
    container.scrollLeftStart = container.scrollLeft;
  };

  const handleMouseMove = (e) => {
    const container = scrollContainerRef.current;
    if (!container || !container.isDragging) return;
    e.preventDefault();
    const x = e.pageX - container.offsetLeft;
    const walk = (x - container.startX) * 1.5;
    container.scrollLeft = container.scrollLeftStart - walk;
  };

  const handleMouseUpOrLeave = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.isDragging = false;
  };

  const [activeYear, setActiveYear] = useState(new Date().getFullYear());
  const [activeMonth, setActiveMonth] = useState(new Date().getMonth()); // 0-indexed

  // Collapsible section states
  const [collapseMeetings, setCollapseMeetings] = useState(false);
  const [collapseTasks, setCollapseTasks] = useState(false);
  const [collapseCalls, setCollapseCalls] = useState(false);

  // Master lists from API
  const [customers, setCustomers] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [deletingTaskId, setDeletingTaskId] = useState(null);
  const [deletingMeetingId, setDeletingMeetingId] = useState(null);
  const [deletingCallId, setDeletingCallId] = useState(null);
  const [calls, setCalls] = useState([]);
  const [callDateScope, setCallDateScope] = useState('day');
  const [isImportingCalls, setIsImportingCalls] = useState(false);
  const [isExportingCalls, setIsExportingCalls] = useState(false);
  const [callImportStatus, setCallImportStatus] = useState(null);

  // Modals visibility
  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState(null);
  const [meetingUpdateForm, setMeetingUpdateForm] = useState({ location: '', startTime: '', endTime: '' });
  const [isUpdatingMeeting, setIsUpdatingMeeting] = useState(false);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showCallModal, setShowCallModal] = useState(false);
  const [editingCall, setEditingCall] = useState(null);
  const [showActionOverlay, setShowActionOverlay] = useState(false);

  // Selected item context for actions modal
  const [selectedMeeting, setSelectedMeeting] = useState(null);
  
  // Attachments state
  const [attachments, setAttachments] = useState([]);
  const [attachmentStatus, setAttachmentStatus] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');
  const [rescheduleForm, setRescheduleForm] = useState({ scheduledAt: '', meetingType: 'Follow-up Discussion' });

  // Autocomplete & autocomplete lists
  const [companySearch, setCompanySearch] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [suggestedCompanies, setSuggestedCompanies] = useState([]);
  const [suggestedContacts, setSuggestedContacts] = useState([]);

  // Form input states
  // Meeting Log
  const [meetingForm, setMeetingForm] = useState(emptyMeetingForm);
  const [isSavingMeeting, setIsSavingMeeting] = useState(false);
  const [isSubmittingMom, setIsSubmittingMom] = useState(false);
  const [isResolvingLocation, setIsResolvingLocation] = useState(false);
  const [geoLocation, setGeoLocation] = useState('Location unavailable');
  const [showMomForm, setShowMomForm] = useState(false);

  // Task Log
  const [taskForm, setTaskForm] = useState({
    id: null,
    subject: '',
    dueDate: '',
    status: 'NOT_STARTED',
    priority: 'NORMAL'
  });

  // Call Log
  const [callForm, setCallForm] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    relatedTo: 'LEADS',
    callType: 'OUTGOING',
    callResult: 'NONE',
    subject: '',
    description: '',
    notes: ''
  });
  const [showDialerDirectory, setShowDialerDirectory] = useState(false);
  const [dialerSearch, setDialerSearch] = useState('');

  // Contact Profile autocomplete search state
  const [contactProfileSearch, setContactProfileSearch] = useState('');
  const [showContactProfileDropdown, setShowContactProfileDropdown] = useState(false);

  // New Customer entry form state inside Call outcome modal
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({
    name: '',
    companyName: '',
    phone: '',
    email: '',
    designation: ''
  });

  // MOM Form state (inside Action Overlay)
  const [momNotes, setMomNotes] = useState('');
  const [productsCatalog, setProductsCatalog] = useState([]);
  const productNames = useMemo(() => buildProductNameLookup(productsCatalog), [productsCatalog]);
  const [momForm, setMomForm] = useState({
    productsPitched: [],
    budget: '',
    timeline: '0-3 Months',
    leadType: 'Warm',
    isInterested: true,
    competitorsMentioned: '',
    alreadyPitchedToOrg: false,
    pitchedToWhom: '',
    pitchedByWhom: '',
    currentBlockers: '',
    nextStep: 'Technical Discussion',
    followUpDate: ''
  });
  const [currentUserMoms, setCurrentUserMoms] = useState([]);
  const [meetingLoadError, setMeetingLoadError] = useState(false);
  const meetingActivities = useMemo(
    () => buildMeetingActivities(meetings, currentUserMoms, customers),
    [meetings, currentUserMoms, customers],
  );
  const datedCalls = useMemo(() => calls.filter(Boolean).map(call => ({
    call,
    date: getCallDateObject(call),
  })), [calls]);
  const selectedActivity = meetingActivities.find(activity =>
    activity.meeting && areSameMeeting(activity.meeting, selectedMeeting)
  );
  const latestActivityDate = useMemo(() => {
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const dates = [
      ...meetingActivities.map(({ date }) => date),
      ...tasks.map(task => activityDate(task.dueDate)),
      ...datedCalls.map(({ date }) => date),
    ];
    return dates.reduce((latest, date) =>
      date && date <= today && (!latest || date > latest) ? date : latest, null);
  }, [meetingActivities, tasks, datedCalls]);

  // Fetch initial master lists from backend API
  const fetchData = async () => {
    const loadId = ++latestLoad.current;
    setIsLoading(true);
    const userId = localStorage.getItem('userId') || '2';
    const loadList = async (request, setList) => {
      const list = activityList(await request);
      if (!list) throw new Error('Unexpected activity response');
      if (loadId === latestLoad.current) setList(list);
    };
    const [meetingResult, momResult] = await Promise.allSettled([
      loadList(getAllMeetingLogs(), setMeetings),
      loadList(getAllMomDetailsByCurrentUser(), setCurrentUserMoms),
      loadList(getAllCustomersByUserId(userId), setCustomers),
      loadList(getTaskLogs(), setTasks),
      loadList(getCalls(), setCalls),
      loadList(getAllProducts(), setProductsCatalog),
    ]);
    if (loadId === latestLoad.current) {
      setMeetingLoadError(meetingResult.status === 'rejected' || momResult.status === 'rejected');
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Sync selectedMeeting values to momForm when selectedMeeting changes
  useEffect(() => {
    if (selectedMeeting) {
      const initProducts = selectedMeeting.pitchedProducts 
        ? [selectedMeeting.pitchedProducts] 
        : selectedMeeting.product 
        ? [selectedMeeting.product] 
        : [];
      
      setMomNotes(selectedMeeting.notes || selectedMeeting.momDescription || '');
      
      setMomForm({
        productsPitched: initProducts,
        budget: selectedMeeting.dealValue || selectedMeeting.budget || '',
        timeline: selectedMeeting.timeline || '0-3 Months',
        leadType: selectedMeeting.priority || selectedMeeting.leadType || 'Warm',
        isInterested: selectedMeeting.isInterested !== undefined ? selectedMeeting.isInterested : true,
        competitorsMentioned: selectedMeeting.competitors || '',
        alreadyPitchedToOrg: selectedMeeting.alreadyPitched !== undefined ? selectedMeeting.alreadyPitched : false,
        pitchedToWhom: selectedMeeting.contactPersonName || selectedMeeting.contactPerson || '',
        pitchedByWhom: username || 'Sales Manager',
        currentBlockers: selectedMeeting.blockers || '',
        nextStep: selectedMeeting.nextStep || 'Technical Discussion',
        followUpDate: selectedMeeting.followUpDate ? getLocalDatetimeString(selectedMeeting.followUpDate).slice(0, 10) : ''
      });
    } else {
      setMomNotes('');
      setMomForm({
        productsPitched: [],
        budget: '',
        timeline: '0-3 Months',
        leadType: 'Warm',
        isInterested: true,
        competitorsMentioned: '',
        alreadyPitchedToOrg: false,
        pitchedToWhom: '',
        pitchedByWhom: '',
        currentBlockers: '',
        nextStep: 'Technical Discussion',
        followUpDate: ''
      });
    }
  }, [selectedMeeting, username]);

  // Product selection handler for MOM form
  const handleMOMProductCheck = (label) => {
    const isChecked = momForm.productsPitched.includes(label);
    if (isChecked) {
      setMomForm((prev) => ({
        ...prev,
        productsPitched: prev.productsPitched.filter((p) => p !== label)
      }));
    } else {
      setMomForm((prev) => ({
        ...prev,
        productsPitched: [...prev.productsPitched, label]
      }));
    }
  };

  const openMeetingActions = (meeting) => {
    setSelectedMeeting(meeting);
    setAttachments([]);
    setAttachmentStatus(null);
    fetchAttachments(meeting);
    setShowActionOverlay(true);
  };

  const closeMeetingActions = () => {
    latestAttachmentLoad.current += 1;
    setShowActionOverlay(false);
    setShowRescheduleModal(false);
    setSelectedMeeting(null);
    setAttachments([]);
    setAttachmentStatus(null);
    setMomNotes('');
    setShowMomForm(false);
  };

  const openRescheduleModal = () => {
    const existingStartTime = activityDate(
      selectedMeeting.startTime || selectedMeeting.start_time || selectedMeeting.scheduledTime ||
      selectedMeeting.scheduled_time || selectedMeeting.meetingDate || selectedMeeting.meeting_date
    ) || activityDate(
      `${selectedMeeting.scheduledDate || selectedMeeting.scheduled_date || ''}T${selectedMeeting.scheduledTime || selectedMeeting.scheduled_time || ''}`
    );
    const now = new Date();
    const defaultStartTime = existingStartTime && existingStartTime > now
      ? existingStartTime
      : new Date(now.getTime() + 30 * 60 * 1000);
    const meetingType = selectedMeeting.meetingType || selectedMeeting.meeting_type || 'Follow-up Discussion';

    setRescheduleForm({
      scheduledAt: formatDateTimeLocal(defaultStartTime),
      meetingType
    });
    setRescheduleError('');
    setShowRescheduleModal(true);
  };

  const handleRescheduleMeeting = async (e) => {
    e.preventDefault();
    const plannedMeetingId = getRescheduleMeetingId(selectedMeeting, selectedActivity);
    if (!plannedMeetingId) {
      setRescheduleError('A meeting ID is unavailable, so this meeting cannot be rescheduled.');
      return;
    }

    const scheduledDate = new Date(rescheduleForm.scheduledAt);
    if (!rescheduleForm.scheduledAt || Number.isNaN(scheduledDate.getTime())) {
      setRescheduleError('Choose a valid meeting date and time.');
      return;
    }
    if (scheduledDate.getTime() < Date.now()) {
      setRescheduleError('The meeting date and time must be in the future.');
      return;
    }
    if (!rescheduleForm.meetingType.trim()) {
      setRescheduleError('Enter a meeting type.');
      return;
    }

    const [datePart, time] = rescheduleForm.scheduledAt.split('T');
    const scheduledTime = `${time}:00`;
    const numericMeetingId = Number(plannedMeetingId);
    const meetingId = Number.isSafeInteger(numericMeetingId) ? numericMeetingId : plannedMeetingId;
    setIsRescheduling(true);
    setRescheduleError('');

    try {
      const response = await updatePlannedMeetingSchedule({
        meetingId,
        scheduledTime,
        scheduledDate: datePart,
        meetingType: rescheduleForm.meetingType.trim()
      });
      if (response?.statusCode != null && Number(response.statusCode) !== 200) {
        throw new Error(response.message || response.error || 'Meeting rescheduling failed.');
      }

      setShowRescheduleModal(false);
      alert('Meeting rescheduled successfully!');
      await fetchData();
    } catch (error) {
      const backendData = error?.response?.data;
      const backendMessage = typeof backendData === 'string'
        ? backendData
        : backendData?.message || backendData?.error || error.message;
      setRescheduleError(backendMessage || 'Meeting rescheduling failed.');
    } finally {
      setIsRescheduling(false);
    }
  };

  // Fetch attachments when a meeting is selected
  const fetchAttachments = async (meeting) => {
    const loadId = ++latestAttachmentLoad.current;
    const { meetingId, meetingLogId } = getAttachmentMeetingIds(meeting);
    try {
      let attachmentRes;
      if (meetingLogId) {
        attachmentRes = await getAttachmentForMeetingLog(meetingLogId);
      } else if (meetingId) {
        attachmentRes = await getAttachmentForMeeting(meetingId);
      }
      if (loadId === latestAttachmentLoad.current) {
        setAttachments(activityList(attachmentRes) ?? []);
      }
    } catch (err) {
      console.error('Error loading attachments:', err);
      if (loadId === latestAttachmentLoad.current) setAttachments([]);
    }
  };

  // Reverse geocoding helper using OpenStreetMap Nominatim
  const getAddressFromCoords = async (latitude, longitude) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
      );
      if (response.ok) {
        const data = await response.json();
        return data.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
      }
    } catch (error) {
      console.error('Reverse geocoding error:', error);
    }
    return `Lat: ${latitude.toFixed(4)}, Lng: ${longitude.toFixed(4)}`;
  };

  // Resolve current GPS address
  const handleResolveLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setIsResolvingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const address = await getAddressFromCoords(latitude, longitude);
        setMeetingForm((prev) => prev.isVirtual ? prev : { ...prev, locationName: address });
        setIsResolvingLocation(false);
      },
      (error) => {
        console.error('GPS error:', error);
        alert('Failed to resolve GPS coordinates: ' + error.message);
        setIsResolvingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Helper to resolve customer company name
  const getCustomerCompanyName = (c) => {
    if (!c) return '';
    if (typeof c.companyName === 'string' && c.companyName.trim()) {
      return c.companyName.trim();
    }
    if (c.company && typeof c.company === 'object' && typeof c.company.companyName === 'string') {
      return c.company.companyName.trim();
    }
    if (typeof c.company === 'string' && c.company.trim() && isNaN(c.company)) {
      return c.company.trim();
    }
    if (typeof c.company_name === 'string' && c.company_name.trim()) {
      return c.company_name.trim();
    }
    return '';
  };

  // Helper to resolve customer contact display name
  const getCustomerDisplayName = (c) => {
    if (!c) return '';
    
    // 1. Check first and last name
    const first = typeof c.firstName === 'string' ? c.firstName.trim() : typeof c.first_name === 'string' ? c.first_name.trim() : '';
    const last = typeof c.lastName === 'string' ? c.lastName.trim() : typeof c.last_name === 'string' ? c.last_name.trim() : '';
    const full = `${first} ${last}`.trim();
    if (full) return full;

    // 2. Check explicit contact person / customer / name fields
    const names = [
      c.contactPersonName,
      c.contactPerson,
      c.contact_person_name,
      c.contact_person,
      c.customerName,
      c.customer_name,
      c.name
    ];
    for (const n of names) {
      if (typeof n === 'string' && n.trim()) {
        return n.trim();
      }
    }

    // 3. Fallback to company name if available
    const comp = getCustomerCompanyName(c);
    if (comp) return comp;

    // 4. Final fallback to ID
    return `Customer #${c.id || c.customerId || 'Entry'}`;
  };

  // Helper to resolve call customer display name
  const getCallCustomerName = (call) => {
    if (!call) return 'N/A';
    if (call.customerName) return call.customerName;
    if (typeof call.customer === 'string' && call.customer.trim()) return call.customer.trim();
    if (call.customer && typeof call.customer === 'object') {
      const name = getCustomerDisplayName(call.customer);
      if (name) return name;
    }
    if (call.customerId && customers && customers.length > 0) {
      const found = customers.find((c) => String(c.id) === String(call.customerId));
      if (found) return getCustomerDisplayName(found);
    }
    if (call.companyName) return call.companyName;
    return 'N/A';
  };

  // Helper to resolve call category
  const getCallCategory = (call) => {
    if (!call) return 'LEADS';
    const cat = call.relatedTo || call.category || call.related_to || 'LEADS';
    return String(cat).toUpperCase();
  };

  // Form autocomplete handlers
  const handleCompanyChange = (val) => {
    setCompanySearch(val);
    setMeetingForm((prev) => ({ ...prev, companyName: val }));
    const query = val.trim().toLowerCase();
    if (query.length > 1) {
      // Find unique matching company names in customer database
      const seen = new Set();
      const matches = [];
      for (const c of customers) {
        const company = getCustomerCompanyName(c) || (typeof c?.name === 'string' ? c.name.trim() : '');
        const nameMatch = typeof c?.name === 'string' && c.name.toLowerCase().includes(query);
        if (!company || (!company.toLowerCase().includes(query) && !nameMatch)) continue;
        const key = company.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        matches.push(company);
      }
      setSuggestedCompanies(matches);
    } else {
      setSuggestedCompanies([]);
    }
  };

  const handleContactChange = (val) => {
    setContactSearch(val);
    setMeetingForm((prev) => ({ ...prev, contactPersonName: val }));
    if (val.trim().length > 1) {
      const matches = customers.filter(
        (c) => c.contactPerson && c.contactPerson.toLowerCase().includes(val.toLowerCase())
      );
      setSuggestedContacts(matches);
    } else {
      setSuggestedContacts([]);
    }
  };

  const selectCompany = (companyName) => {
    const key = companyName.trim().toLowerCase();
    const matchingCustomers = customers.filter(
      (c) => (getCustomerCompanyName(c) || (typeof c?.name === 'string' ? c.name.trim() : '')).toLowerCase() === key
    );
    const singleCustomer = matchingCustomers.length === 1 ? matchingCustomers[0] : null;
    const rawContactName = singleCustomer
      ? (singleCustomer.contactPerson || singleCustomer.contactPersonName || singleCustomer.name || '').trim()
      : '';
    const autoFillContact = rawContactName && rawContactName.toLowerCase() !== key ? rawContactName : '';
    setMeetingForm((prev) => ({
      ...prev,
      companyName,
      ...(autoFillContact ? { contactPersonName: autoFillContact } : {})
    }));
    setCompanySearch(companyName);
    if (autoFillContact) {
      setContactSearch(autoFillContact);
    }
    setSuggestedCompanies([]);
  };

  const selectContact = (cust) => {
    setMeetingForm((prev) => ({
      ...prev,
      contactPersonName: cust.contactPerson || cust.name || '',
      companyName: cust.companyName || prev.companyName || ''
    }));
    setContactSearch(cust.contactPerson || cust.name || '');
    setSuggestedContacts([]);
  };

  // Helper function to format date to local ISO (YYYY-MM-DDTHH:mm:ss) without timezone conversion
  const formatToLocalISO = (date) => {
    if (!date) return '';
    const d = date instanceof Date ? date : new Date(date);
    const pad = (n) => String(n).padStart(2, '0');

    const yyyy = d.getFullYear();
    const MM = pad(d.getMonth() + 1);
    const dd = pad(d.getDate());
    const hh = pad(d.getHours());
    const mm = pad(d.getMinutes());
    const ss = pad(d.getSeconds());

    return `${yyyy}-${MM}-${dd}T${hh}:${mm}:${ss}`;
  };

  // Action submit handlers
  const openMeetingForm = () => {
    setMeetingForm({
      ...emptyMeetingForm,
      startTime: getLocalDatetimeString(selectedDate, 9),
      endTime: getLocalDatetimeString(selectedDate, 10),
    });
    setShowMeetingModal(true);
  };

  const handleSaveMeeting = async (e) => {
    e.preventDefault();
    if (isSavingMeeting) return;
    setIsSavingMeeting(true);
    try {
      const payload = {
        companyName: meetingForm.companyName,
        contactName: meetingForm.contactPersonName,
        location: meetingForm.isVirtual ? VIRTUAL_MEETING_LOCATION : meetingForm.locationName || 'Mumbai Office',
        startTime: formatToLocalISO(meetingForm.startTime),
        endTime: formatToLocalISO(meetingForm.endTime)
      };

      console.log('Saving meeting with payload:', payload);

      await saveMeetingLog(payload);

      alert('Meeting saved successfully!');
      setShowMeetingModal(false);
      // Reset form
      setMeetingForm(emptyMeetingForm);
      setCompanySearch('');
      setContactSearch('');
      fetchData();
    } catch (error) {
      console.error('Error saving meeting:', error);
      console.error('Error response:', error?.response);
      console.error('Error data:', error?.response?.data);
      alert('Error saving meeting: ' + (error?.response?.data?.message || error?.response?.data?.error || error.message));
    } finally {
      setIsSavingMeeting(false);
    }
  };

  const handleOpenEditMeeting = (meeting) => {
    setEditingMeeting(meeting);
    setMeetingUpdateForm({
      location: meeting.locationName || meeting.location || '',
      startTime: formatDateTimeLocal(meeting.startTime || meeting.start_time),
      endTime: formatDateTimeLocal(meeting.endTime || meeting.end_time),
    });
  };

  const handleUpdateMeeting = async (e) => {
    e.preventDefault();
    const meetingId = editingMeeting?.meetingLogId || editingMeeting?.meeting_log_id ||
      editingMeeting?.logId || editingMeeting?.log_id || editingMeeting?.id;
    const startTime = new Date(meetingUpdateForm.startTime);
    const endTime = new Date(meetingUpdateForm.endTime);

    if (!meetingId) {
      alert('This meeting log has no ID and cannot be updated.');
      return;
    }
    if (!meetingUpdateForm.location.trim()) {
      alert('Enter a meeting location.');
      return;
    }
    if (!meetingUpdateForm.startTime || Number.isNaN(startTime.getTime()) ||
      !meetingUpdateForm.endTime || Number.isNaN(endTime.getTime())) {
      alert('Choose valid start and end times.');
      return;
    }
    if (endTime <= startTime) {
      alert('The end time must be after the start time.');
      return;
    }

    setIsUpdatingMeeting(true);
    try {
      await updateMeetingLog(meetingId, {
        location: meetingUpdateForm.location.trim(),
        startTime: formatToLocalISO(meetingUpdateForm.startTime),
        endTime: formatToLocalISO(meetingUpdateForm.endTime),
      });
      setEditingMeeting(null);
      await fetchData();
    } catch (error) {
      alert('Failed to update meeting: ' + (error?.response?.data?.message || error?.response?.data?.error || error.message));
    } finally {
      setIsUpdatingMeeting(false);
    }
  };

  const handleSaveTask = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        subject: taskForm.subject,
        dueDate: taskForm.dueDate || new Date().toISOString().split('T')[0],
        status: taskForm.status,
        priority: taskForm.priority
      };
      if (taskForm.id) {
        payload.id = taskForm.id;
        payload.taskLogId = taskForm.id;
      }
      await saveOrUpdateTaskLog(payload);
      alert(taskForm.id ? 'Task log updated successfully!' : 'Task log saved successfully!');
      setShowTaskModal(false);
      setTaskForm({ id: null, subject: '', dueDate: '', status: 'NOT_STARTED', priority: 'NORMAL' });
      fetchData();
    } catch (error) {
      alert('Error saving task: ' + (error?.response?.data?.message || error.message));
    }
  };

  const handleDeleteTask = async (task, e) => {
    e?.stopPropagation();
    const taskId = task?.id || task?.taskLogId;
    if (!taskId || deletingTaskId) return;
    if (!window.confirm(`Delete task "${task.subject || 'this task'}"? This cannot be undone.`)) return;

    setDeletingTaskId(String(taskId));
    try {
      await deleteTaskLog(taskId);
      await fetchData();
    } catch (error) {
      alert('Failed to delete task: ' + (error?.response?.data?.message || error?.response?.data?.error || error.message));
    } finally {
      setDeletingTaskId(null);
    }
  };

  const handleDeleteMeeting = async (meeting, e) => {
    e?.stopPropagation();
    const meetingId = meeting?.meetingLogId || meeting?.logId || meeting?.id;
    if (!meetingId || deletingMeetingId) return;
    if (!window.confirm(`Delete meeting "${meeting.companyName || meeting.name || 'this meeting'}"? This cannot be undone.`)) return;

    setDeletingMeetingId(String(meetingId));
    try {
      await deleteMeetingLog(meetingId);
      await fetchData();
    } catch (error) {
      alert('Failed to delete meeting: ' + (error?.response?.data?.message || error?.response?.data?.error || error.message));
    } finally {
      setDeletingMeetingId(null);
    }
  };

  const handleDeleteCall = async (call, e) => {
    e?.stopPropagation();
    const callId = call?.id || call?.callId;
    if (!callId || deletingCallId) return;
    if (!window.confirm(`Delete call "${call.subject || 'this call'}"? This cannot be undone.`)) return;

    setDeletingCallId(String(callId));
    try {
      await deleteCall(callId);
      await fetchData();
    } catch (error) {
      alert('Failed to delete call: ' + (error?.response?.data?.message || error?.response?.data?.error || error.message));
    } finally {
      setDeletingCallId(null);
    }
  };

  const handleEditCall = (call) => {
    const callId = call.id || call.callId || call.call_id;
    if (!callId) {
      alert('Unable to edit this call because its ID is unavailable.');
      return;
    }

    const customer = call.customer && typeof call.customer === 'object' ? call.customer : null;
    const customerName = getCallCustomerName(call);
    const customerPhone = call.customerPhone || call.customer_phone ||
      customer?.phoneNo || customer?.phone || customer?.mobileNo || '';

    setEditingCall(call);
    setCallForm({
      customerId: String(call.customerId ?? call.customer_id ?? customer?.id ?? ''),
      customerName: customerName === 'N/A' ? '' : customerName,
      customerPhone,
      relatedTo: getCallCategory(call),
      callType: call.callType || call.call_type || 'OUTGOING',
      callResult: call.callResult || call.call_result || 'NONE',
      subject: call.subject || '',
      description: call.description || '',
      notes: call.notes || ''
    });
    setContactProfileSearch(customerName === 'N/A' ? '' : customerName);
    setShowNewCustomerForm(false);
    setShowContactProfileDropdown(false);
    setShowCallModal(true);
  };

  const handleOpenNewCall = () => {
    setEditingCall(null);
    setCallForm({
      customerId: '',
      customerName: '',
      customerPhone: '',
      relatedTo: 'LEADS',
      callType: 'OUTGOING',
      callResult: 'NONE',
      subject: '',
      description: '',
      notes: ''
    });
    setContactProfileSearch('');
    setShowContactProfileDropdown(false);
    setShowNewCustomerForm(false);
    setShowCallModal(true);
  };

  const handleCallImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!['csv', 'xlsx'].includes(extension)) {
      setCallImportStatus({ type: 'error', message: 'Choose a CSV or XLSX file.' });
      e.target.value = '';
      return;
    }

    setIsImportingCalls(true);
    setCallImportStatus(null);
    try {
      const response = await importCallsExcel(file);
      const result = response?.data && typeof response.data === 'object' ? response.data : response;
      const errors = Array.isArray(result?.errors) ? result.errors : [];
      const successCount = Number(result?.successCount || 0);
      const failedCount = Number(result?.failedCount || 0);
      const errorMessages = errors.map((item) => (
        typeof item === 'string' ? item : item?.message || JSON.stringify(item)
      ));

      setCallImportStatus({
        type: failedCount > 0 ? 'warning' : 'success',
        message: response?.message || result?.message || `Import completed: ${successCount} succeeded, ${failedCount} failed.`,
        errors: errorMessages
      });
      await fetchData();
      if (successCount > 0 || failedCount === 0) {
        setCallDateScope('all');
        setCollapseCalls(false);
      }
    } catch (error) {
      const backendData = error?.response?.data;
      const backendMessage = typeof backendData === 'string'
        ? backendData
        : backendData?.message || backendData?.error || 'Call import failed.';
      setCallImportStatus({ type: 'error', message: backendMessage });
    } finally {
      setIsImportingCalls(false);
      if (callImportInputRef.current) callImportInputRef.current.value = '';
    }
  };

  const handleCallExport = async () => {
    setIsExportingCalls(true);
    setCallImportStatus(null);
    try {
      const response = await exportCallsExcel();
      const disposition = response.headers?.['content-disposition'] || '';
      const filenameMatch = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i);
      const filename = decodeURIComponent(filenameMatch?.[1] || filenameMatch?.[2] || 'calls_export.xlsx');
      const blob = response.data instanceof Blob
        ? response.data
        : new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(downloadUrl);
      setCallImportStatus({ type: 'success', message: 'Calls exported successfully.' });
    } catch (error) {
      const backendData = error?.response?.data;
      const backendMessage = typeof backendData === 'string'
        ? backendData
        : backendData?.message || backendData?.error || 'Call export failed.';
      setCallImportStatus({ type: 'error', message: backendMessage });
    } finally {
      setIsExportingCalls(false);
    }
  };

  const handleSaveCall = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...(editingCall ? { id: editingCall.id || editingCall.callId || editingCall.call_id } : {}),
        customerId: callForm.customerId ? Number(callForm.customerId) : null,
        relatedTo: callForm.relatedTo,
        callType: callForm.callType,
        callResult: callForm.callResult,
        subject: callForm.subject || `Call to ${callForm.customerName || 'client'}`,
        description: callForm.description,
        notes: callForm.notes,
        callDate: editingCall
          ? editingCall.callDate || editingCall.call_date ||
            getLocalDateString(getCallDateObject(editingCall) || selectedDate)
          : getLocalDateString(selectedDate)
      };
      await saveOrUpdateCall(payload);
      alert(editingCall ? 'Call log updated successfully!' : 'Call log saved successfully!');
      setShowCallModal(false);
      setEditingCall(null);
      setCallForm({ customerId: '', customerName: '', customerPhone: '', relatedTo: 'LEADS', callType: 'OUTGOING', callResult: 'NONE', subject: '', description: '', notes: '' });
      fetchData();
    } catch (error) {
      const backendData = error?.response?.data;
      const backendMessage = typeof backendData === 'string'
        ? backendData
        : backendData?.message || backendData?.error || JSON.stringify(backendData);
      console.error('Call save 400 response:', backendData);
      alert('Error logging call: ' + (backendMessage || error.message));
    }
  };

  const handleCreateCustomerInModal = async () => {
    if (!newCustomerForm.name.trim()) {
      alert('Please enter a customer contact name.');
      return;
    }
    setIsSavingCustomer(true);
    try {
      const userId = localStorage.getItem('userId') || '2';
      const nameTrimmed = newCustomerForm.name.trim();
      const nameParts = nameTrimmed.split(' ');
      const firstName = nameParts[0] || nameTrimmed;
      const lastName = nameParts.slice(1).join(' ') || '';

      const payload = {
        firstName: firstName,
        lastName: lastName,
        name: nameTrimmed,
        contactPersonName: nameTrimmed,
        contactPerson: nameTrimmed,
        customerName: nameTrimmed,
        companyName: newCustomerForm.companyName.trim() || nameTrimmed,
        phone: newCustomerForm.phone.trim(),
        phoneNo: newCustomerForm.phone.trim(),
        mobileNo: newCustomerForm.phone.trim(),
        email: newCustomerForm.email.trim(),
        designation: newCustomerForm.designation.trim(),
        userId: Number(userId)
      };
      const res = await saveCustomer(payload);
      alert('Customer saved successfully!');
      
      // Refresh customer list from API using getAllCustomersByUserId
      const freshListRes = await getAllCustomersByUserId(userId);
      const freshList = Array.isArray(freshListRes?.data) ? freshListRes.data : Array.isArray(freshListRes) ? freshListRes : [];
      setCustomers(freshList);

      const createdId = res?.data?.id || res?.id || (freshList.length > 0 ? freshList[0].id : '');
      setCallForm((prev) => ({
        ...prev,
        customerId: String(createdId || ''),
        customerName: payload.name,
        customerPhone: payload.phone,
        subject: `Call with ${payload.name}`
      }));

      setNewCustomerForm({ name: '', companyName: '', phone: '', email: '', designation: '' });
      setShowNewCustomerForm(false);
    } catch (err) {
      alert('Error saving customer: ' + (err?.response?.data?.message || err.message));
    } finally {
      setIsSavingCustomer(false);
    }
  };

  // Geolocation Check-in Action
  const handleCheckIn = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        try {
          const payload = {
            meetingId: selectedMeeting?.meetingId || selectedMeeting?.id || null,
            meetingLogId: selectedMeeting?.meetingLogId || selectedMeeting?.id || null,
            latitude: latitude,
            longitude: longitude
          };
          await meetingCheckIn(payload);
          setGeoLocation(`${latitude}, ${longitude}`);
          alert('Checked into meeting successfully!');
        } catch (error) {
          alert('Check-in failed: ' + (error?.response?.data?.message || error.message));
        }
      },
      (error) => {
        alert('Failed to get geolocation for check-in: ' + error.message);
      }
    );
  };

  // Upload meeting attachment
  const handleFileUpload = async (e) => {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    e.currentTarget.value = '';

    const loadId = latestAttachmentLoad.current;
    setAttachmentStatus(null);
    setIsUploading(true);
    try {
      await uploadMeetingAttachment({ file, ...getAttachmentMeetingIds(selectedMeeting) });
      if (loadId === latestAttachmentLoad.current) {
        setAttachmentStatus({ type: 'success', message: 'Attachment uploaded.' });
        await fetchAttachments(selectedMeeting);
      }
    } catch (err) {
      if (loadId === latestAttachmentLoad.current) {
        const details = err?.response?.data;
        const message = typeof details === 'string' ? details : details?.message || details?.error;
        setAttachmentStatus({ type: 'error', message: message || err.message || 'Could not upload the attachment.' });
      }
    } finally {
      setIsUploading(false);
    }
  };

  const getStageNumber = (stageVal) => {
    if (!stageVal) return 1;
    if (typeof stageVal === 'number') return stageVal;
    const clean = String(stageVal).toUpperCase().replace(/[\s-]+/g, '_');
    const mapping = {
      NEW_LEAD: 1,
      INITIAL_CONTACT: 1,
      CONTACTED: 2,
      TECH_DISCUSSION: 2,
      QUALIFIED: 3,
      DEMO: 3,
      PROPOSAL_SENT: 4,
      PROPOSAL: 4,
      NEGOTIATION: 5,
      WON: 6,
      LOST: 7
    };
    return mapping[clean] || 1;
  };

  // Submit MOM form details
  const handleMOMSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingMom) return;
    setIsSubmittingMom(true);
    try {
      const payload = {
        account_id: String(selectedMeeting?.customerId || ''),
        salesman_id: String(localStorage.getItem('userId') || selectedMeeting?.createdBy || '2'),
        engagement_type: selectedMeeting?.meetingId ? 'Planned' : 'Ad-hoc',
        stage: getStageNumber(selectedMeeting?.stage),
        geoLocation: geoLocation || 'Location unavailable',
        
        // Root fields for compatibility/logging
        companyName: selectedMeeting?.companyName || selectedMeeting?.name || '',
        contactPersonName: selectedMeeting?.contactPersonName || selectedMeeting?.contactPerson || '',
        momDescription: momNotes,
        
        pitch_details: {
          products_pitched: momForm.productsPitched,
          budget: momForm.budget || 'TBD',
          timeline: momForm.timeline || '0-3 Months',
          lead_type: momForm.leadType || 'Warm',
          is_interested: momForm.isInterested
        },
        
        competition_and_history: {
          competitors_mentioned: momForm.competitorsMentioned || 'None',
          already_pitched_to_org: momForm.alreadyPitchedToOrg,
          pitched_to_whom: momForm.pitchedToWhom || 'Unassigned',
          pitched_by_whom: momForm.pitchedByWhom || username || 'Sales Manager',
          current_blockers: momForm.currentBlockers || 'None'
        },
        
        outcome: {
          next_step: momForm.nextStep || 'Technical Discussion',
          follow_up_date: momForm.followUpDate ? new Date(momForm.followUpDate).toISOString() : null,
          notes: momNotes
        }
      };

      if (selectedMeeting?.meetingId) {
        payload.meetingId = String(selectedMeeting.meetingId);
        payload.meeting_id = String(selectedMeeting.meetingId);
        payload.plannedMeetingId = String(selectedMeeting.meetingId);
      }
      const mLogId = selectedMeeting?.meetingLogId || selectedMeeting?.logId || selectedMeeting?.id;
      if (mLogId) {
        payload.meetingLogId = String(mLogId);
        payload.meeting_log_id = String(mLogId);
      }

      await saveMoMDetailsOfCustomer(payload);
      alert('MOM Details submitted successfully!');
      setGeoLocation('Location unavailable');
      closeMeetingActions();
      fetchData(); // Refresh data to display the update
    } catch (error) {
      alert('MOM Submission failed: ' + (error?.response?.data?.message || error.message));
    } finally {
      setIsSubmittingMom(false);
    }
  };

  // Direct Phone Dialing helper
  const handlePlaceCall = (contact) => {
    if (contact.phone) {
      window.location.href = `tel:${contact.phone}`;
      setEditingCall(null);
      // Autofill call logging form
      setCallForm((prev) => ({
        ...prev,
        customerId: contact.id || '',
        customerName: contact.name || contact.contactPerson || '',
        customerPhone: contact.phone,
        subject: `Call with ${contact.name || contact.contactPerson || ''}`
      }));
      setShowDialerDirectory(false);
      setShowCallModal(true);
    } else {
      alert('This contact does not have a phone number registered.');
    }
  };

  // Generate day strip centered on current month date list
  const getDaysInMonth = (year, month) => {
    const date = new Date(year, month, 1);
    const days = [];
    while (date.getMonth() === month) {
      days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  };

  const daysInMonthList = getDaysInMonth(activeYear, activeMonth);

  // Month navigation
  const prevMonth = () => {
    if (activeMonth === 0) {
      setActiveMonth(11);
      setActiveYear(activeYear - 1);
    } else {
      setActiveMonth(activeMonth - 1);
    }
  };

  const nextMonth = () => {
    if (activeMonth === 11) {
      setActiveMonth(0);
      setActiveYear(activeYear + 1);
    } else {
      setActiveMonth(activeMonth + 1);
    }
  };

  const selectActivityDate = (date) => {
    setSelectedDate(date);
    setActiveMonth(date.getMonth());
    setActiveYear(date.getFullYear());
  };

  const jumpToToday = () => selectActivityDate(new Date());

  // Shift selection day-by-day
  const shiftDay = (direction) => {
    const nextDate = new Date(selectedDate);
    nextDate.setDate(selectedDate.getDate() + direction);
    setSelectedDate(nextDate);
    setActiveMonth(nextDate.getMonth());
    setActiveYear(nextDate.getFullYear());
  };

  const getMonthName = (monthIdx) => {
    return [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ][monthIdx];
  };

  // Filter items matching search and selected date
  const isSameDay = (d1, d2) => {
    return (
      d1.getDate() === d2.getDate() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getFullYear() === d2.getFullYear()
    );
  };

  const activityQuery = searchQuery.trim().toLowerCase();
  const matchingMeetingActivities = meetingActivities.filter(({ company, contact, moms }) =>
    [company, contact, ...moms.flatMap(({ mom }) => Object.values(getSavedMomFields(mom, productNames)))]
      .some(value => String(value ?? '').toLowerCase().includes(activityQuery))
  );
  const displayMeetings = matchingMeetingActivities.filter(activity =>
    activity.date && isSameDay(activity.date, selectedDate)
  );
  const undatedMoms = matchingMeetingActivities.filter(activity => !activity.date && activity.moms.length > 0);

  const getDailyTasks = () => {
    return tasks.filter((t) => {
      const matchSearch =
        searchQuery === '' ||
        (t.subject && t.subject.toLowerCase().includes(searchQuery.toLowerCase()));

      const dateObj = t.dueDate ? new Date(t.dueDate) : null;
      return dateObj && isSameDay(dateObj, selectedDate) && matchSearch;
    });
  };

  // Counter badge helper for day strip
  const getDayActivitiesCount = (dateVal) => {
    const mCount = meetingActivities.filter(activity => activity.date && isSameDay(activity.date, dateVal)).length;

    const tCount = tasks.filter((t) => {
      const d = t.dueDate ? new Date(t.dueDate) : null;
      return d && isSameDay(d, dateVal);
    }).length;

    const cCount = datedCalls.filter(({ date }) => date && isSameDay(date, dateVal)).length;

    return mCount + tCount + cCount;
  };

  const displayTasks = getDailyTasks();
  const displayCalls = datedCalls.filter(({ call, date }) =>
    (callDateScope === 'all' || (date && isSameDay(date, selectedDate))) &&
    [call.notes, call.subject, call.callResult]
      .some(value => String(value ?? '').toLowerCase().includes(activityQuery))
  );
  if (callDateScope === 'all') {
    displayCalls.sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity));
  }

  return (
    <div className="space-y-6 text-slate-100 relative z-20 animate-fade">
      
      {/* HEADER & DYNAMIC USER CONTEXT */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#0b1628]/60 backdrop-blur-md border border-white/5 p-5 rounded-2xl shadow-lg">
        <div>
          <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-indigo-300 bg-clip-text text-transparent">
            {username}'s {title}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">Meetings, MOMs, tasks, and calls</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Quick Search */}
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search meetings, tasks, results..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 rounded-xl bg-slate-900/60 border border-white/5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500/50"
            />
          </div>

          {/* Refresh Action */}
          <button
            onClick={fetchData}
            disabled={isLoading}
            className="p-2 rounded-xl bg-slate-900/60 border border-white/5 hover:border-blue-500/20 text-slate-400 hover:text-white transition-all shadow"
            title="Refresh logs"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin text-blue-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* MONTH NAVIGATOR & DATE NAVIGATION STRIP */}
      <div className="bg-[#0b1628]/60 border border-white/5 rounded-2xl p-5 shadow-lg space-y-4">
        
        {/* Month Selector */}
        <div className="flex flex-wrap justify-between items-center gap-2 px-2">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous month" onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-slate-800/80 text-slate-400 hover:text-white transition">
              <ChevronLeft className="h-4 w-4" />
            </button>
            
            <button
              onClick={jumpToToday}
              className="px-4 py-1 rounded-xl text-sm font-bold text-slate-200 hover:bg-slate-800 transition uppercase tracking-wider"
              title="Jump to today"
            >
              {getMonthName(activeMonth)} {activeYear}
            </button>

            <button type="button" aria-label="Next month" onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-slate-800/80 text-slate-400 hover:text-white transition">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {latestActivityDate && !isSameDay(latestActivityDate, selectedDate) && (
              <button type="button" onClick={() => {
                selectActivityDate(latestActivityDate);
                setFilterType('All');
              }} className="rounded-lg border border-slate-700 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800">
                Latest activity · {latestActivityDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              </button>
            )}
            <button type="button" onClick={jumpToToday}
              className="px-3 py-1 bg-blue-600/10 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/20 hover:border-blue-500 rounded-lg text-xs font-bold transition uppercase tracking-widest">
              Today
            </button>
          </div>
        </div>

        {/* Day Selector Strip */}
        <div className="flex items-center gap-2">
          {/* Previous Day arrow */}
          <button
            onClick={() => shiftDay(-1)}
            className="p-2 rounded-xl bg-slate-900/40 border border-white/5 hover:bg-slate-800 text-slate-400 hover:text-white transition shrink-0"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {/* Horizontal scroll week strip */}
          <div
            ref={scrollContainerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            className="flex-1 flex overflow-x-auto gap-2 py-2 hide-scrollbar scroll-smooth cursor-grab active:cursor-grabbing select-none"
          >
            {daysInMonthList.map((day, idx) => {
              const isSelected = isSameDay(day, selectedDate);
              const isToday = isSameDay(day, new Date());
              const count = getDayActivitiesCount(day);
              
              const dayStr = day.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
              const dateNum = day.getDate();

              return (
                <button
                  key={idx}
                  onClick={() => setSelectedDate(day)}
                  className={`flex-1 min-w-[56px] py-2 flex flex-col items-center justify-center rounded-xl transition-all duration-300 relative border ${
                    isSelected
                      ? 'active-day-btn bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-600/15'
                      : isToday
                      ? 'bg-slate-900/80 border-slate-700 text-slate-100'
                      : 'bg-slate-900/40 border-white/5 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  <span className="text-[9px] font-bold tracking-widest">{dayStr}</span>
                  <span className="text-sm font-bold font-mono mt-0.5">{dateNum}</span>
                  
                  {/* Activity Badge Count */}
                  {count > 0 && (
                    <span className={`absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center text-[9px] font-bold ${
                      isSelected ? 'bg-white text-blue-600' : 'bg-blue-600 text-white'
                    }`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Next Day arrow */}
          <button
            onClick={() => shiftDay(1)
}
            className="p-2 rounded-xl bg-slate-900/40 border border-white/5 hover:bg-slate-800 text-slate-400 hover:text-white transition shrink-0"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

      </div>

      {/* FILTER PILLS */}
      <div className="flex gap-2 border-b border-white/5 pb-2">
        {['All', 'Meetings', 'Tasks', 'Calls'].map((type) => (
          <button
            key={type}
            onClick={() => setFilterType(type)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold tracking-wider transition-all duration-300 ${
              filterType === type
                ? 'bg-blue-600 text-white shadow shadow-blue-500/20'
                : 'bg-slate-900/40 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            {type}
          </button>
        ))}
      </div>

      {/* DAILY AGENDA WRAPPER LISTS */}
      <div className="space-y-4">
        
        {/* SECTION 1: MEETINGS */}
        {(filterType === 'All' || filterType === 'Meetings') && (
          <div className="bg-[#0b1628]/40 border border-white/5 rounded-2xl overflow-hidden shadow">
            
            {/* Header section */}
            <div className="w-full flex justify-between items-center px-5 py-4 bg-slate-900/30 border-b border-white/5">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-blue-400" />
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
                  Meetings
                </h3>
                <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-mono font-bold">
                  {displayMeetings.length}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={openMeetingForm}
                  className="px-2.5 py-1 bg-blue-600/10 hover:bg-blue-600 border border-blue-500/20 hover:border-blue-500 text-blue-400 hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1 animate-fade shadow"
                  title="Log Meeting"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Meeting</span>
                </button>
                <button
                  onClick={() => setCollapseMeetings(!collapseMeetings)}
                  className="p-1 text-slate-400 hover:text-white transition"
                >
                  {collapseMeetings ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4 animate-fade" />}
                </button>
              </div>
            </div>

            {!collapseMeetings && (
              <div className="space-y-3 p-4">
                {meetingLoadError && (
                  <p role="status" className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
                    Some meetings or MOMs could not be loaded. Use Refresh logs to try again.
                  </p>
                )}
                {displayMeetings.map(activity => (
                  <MeetingActivityCard key={activity.key} activity={activity} productNames={productNames} onOpen={openMeetingActions}
                    onEdit={handleOpenEditMeeting} onDelete={handleDeleteMeeting} deletingMeetingId={deletingMeetingId}
                    statusUnavailable={isLoading || meetingLoadError} />
                ))}
                {displayMeetings.length === 0 && (
                  <p className="py-6 text-center text-sm text-slate-400">
                    {isLoading ? 'Loading meetings…' : 'No meetings or completed MOMs for this day.'}
                  </p>
                )}
                {undatedMoms.length > 0 && (
                  <details className="rounded-xl border border-slate-700/70">
                    <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-slate-300">
                      Completed MOMs without a date ({undatedMoms.length})
                    </summary>
                    <div className="space-y-3 px-3 pb-3">
                      {undatedMoms.map(activity => <MeetingActivityCard key={activity.key} activity={activity} productNames={productNames} />)}
                    </div>
                  </details>
                )}
              </div>
            )}
          </div>
        )}

        {/* SECTION 2: TASKS */}
        {(filterType === 'All' || filterType === 'Tasks') && (
          <div className="bg-[#0b1628]/40 border border-white/5 rounded-2xl overflow-hidden shadow">
            
            <div className="w-full flex justify-between items-center px-5 py-4 bg-slate-900/30 border-b border-white/5">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">
                  Tasks
                </h3>
                <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full font-mono font-bold">
                  {displayTasks.length}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setTaskForm({
                      id: null,
                      subject: '',
                      dueDate: getLocalDateString(selectedDate),
                      status: 'NOT_STARTED',
                      priority: 'NORMAL'
                    });
                    setShowTaskModal(true);
                  }}
                  className="px-2.5 py-1 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 hover:border-emerald-500 text-emerald-400 hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1 animate-fade shadow"
                  title="Create Task"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Task</span>
                </button>
                <button
                  onClick={() => setCollapseTasks(!collapseTasks)}
                  className="p-1 text-slate-400 hover:text-white transition"
                >
                  {collapseTasks ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4 animate-fade" />}
                </button>
              </div>
            </div>

            {/* Table block for Tasks */}
            {!collapseTasks && (
              <div className="overflow-x-auto">
                {displayTasks.length > 0 ? (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 bg-slate-900/50 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-5">Task Subject</th>
                        <th className="py-3.5 px-4">Due Date</th>
                        <th className="py-3.5 px-4">Priority</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-xs">
                      {displayTasks.map((task) => (
                        <tr
                          key={task.id || task.taskLogId}
                          onClick={() => {
                            setTaskForm({
                              id: task.id || task.taskLogId,
                              subject: task.subject || '',
                              dueDate: task.dueDate || getLocalDateString(selectedDate),
                              status: task.status || 'NOT_STARTED',
                              priority: task.priority || 'NORMAL'
                            });
                            setShowTaskModal(true);
                          }}
                          className="hover:bg-slate-900/60 transition cursor-pointer group"
                        >
                          {/* Subject */}
                          <td className="py-3.5 px-5 font-bold text-slate-100 text-sm group-hover:text-emerald-400 transition">
                            {task.subject}
                          </td>

                          {/* Due Date */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-slate-300 font-mono text-xs">
                            📅 {task.dueDate || 'No Date'}
                          </td>

                          {/* Priority Badge */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                              task.priority === 'HIGH' || task.priority === 'HIGHEST'
                                ? 'bg-red-500/10 text-red-400 border-red-500/20'
                                : task.priority === 'NORMAL'
                                ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                : 'bg-slate-800 text-slate-400 border-white/5'
                            }`}>
                              {task.priority || 'NORMAL'}
                            </span>
                          </td>

                          {/* Status Badge */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                              task.status === 'COMPLETED'
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                : task.status === 'IN_PROGRESS'
                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                                : 'bg-slate-800 text-slate-400 border-white/5'
                            }`}>
                              {(task.status || 'PENDING').replace(/_/g, ' ')}
                            </span>
                          </td>

                          {/* Action Button */}
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTaskForm({
                                    id: task.id || task.taskLogId,
                                    subject: task.subject || '',
                                    dueDate: task.dueDate || getLocalDateString(selectedDate),
                                    status: task.status || 'NOT_STARTED',
                                    priority: task.priority || 'NORMAL'
                                  });
                                  setShowTaskModal(true);
                                }}
                                className="px-3 py-1.5 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 hover:border-emerald-500 text-emerald-400 hover:text-white rounded-lg text-xs font-bold transition inline-flex items-center gap-1"
                              >
                                <span>Edit Task</span>
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteTask(task, e)}
                                disabled={deletingTaskId === String(task.id || task.taskLogId)}
                                className="p-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-600 hover:text-white disabled:opacity-50 transition"
                                title="Delete task"
                                aria-label={`Delete task ${task.subject || ''}`}
                              >
                                {deletingTaskId === String(task.id || task.taskLogId)
                                  ? <Loader className="h-4 w-4 animate-spin" />
                                  : <Trash2 className="h-4 w-4" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-6 border-t border-white/5 flex flex-col items-center justify-center gap-3 text-center bg-slate-950/20">
                    <p className="text-xs text-slate-500 font-medium">No tasks logged for this day</p>
                    <button
                      onClick={() => {
                        setTaskForm((prev) => ({
                          ...prev,
                          dueDate: getLocalDateString(selectedDate)
                        }));
                        setShowTaskModal(true);
                      }}
                      className="px-4 py-2 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 hover:border-emerald-500 text-emerald-400 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Task
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* SECTION 3: CALLS */}
        {(filterType === 'All' || filterType === 'Calls') && (
          <section aria-labelledby="activity-calls-heading" className="bg-[#0b1628]/40 border border-white/5 rounded-2xl overflow-hidden shadow">
            
            {/* Header section */}
            <div className="w-full flex flex-wrap justify-between items-center gap-3 px-5 py-4 bg-slate-900/30 border-b border-white/5">
              <div>
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-purple-400" />
                  <h3 id="activity-calls-heading" className="text-sm font-bold text-slate-200 uppercase tracking-widest">
                    Calls
                  </h3>
                  <span role="status" className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full font-mono font-bold">
                    <span className="sr-only">Calls shown </span>
                    {displayCalls.length}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {callDateScope === 'day' ? CALL_DATE_FORMAT.format(selectedDate) : 'All dates'} · {datedCalls.length} total calls
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Call date range"
                  value={callDateScope}
                  onChange={event => {
                    setCallDateScope(event.target.value);
                    setCollapseCalls(false);
                  }}
                  className="rounded-lg border border-white/10 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-200 focus-visible:outline-2 focus-visible:outline-purple-400"
                >
                  <option value="day">Selected day</option>
                  <option value="all">All dates</option>
                </select>
                <input
                  ref={callImportInputRef}
                  type="file"
                  accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleCallImport}
                  className="hidden"
                  disabled={isImportingCalls}
                />
                <button
                  type="button"
                  onClick={() => callImportInputRef.current?.click()}
                  disabled={isImportingCalls}
                  className="px-2.5 py-1 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 hover:border-emerald-500 text-emerald-400 hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow disabled:opacity-60"
                  title="Import calls from CSV or XLSX"
                >
                  {isImportingCalls ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  <span>{isImportingCalls ? 'Importing' : 'Import'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCallExport}
                  disabled={isExportingCalls}
                  className="px-2.5 py-1 bg-blue-600/10 hover:bg-blue-600 border border-blue-500/20 hover:border-blue-500 text-blue-400 hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow disabled:opacity-60"
                  title="Export calls to Excel"
                >
                  {isExportingCalls ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  <span>{isExportingCalls ? 'Exporting' : 'Export'}</span>
                </button>
                <button
                  onClick={handleOpenNewCall}
                  className="px-2.5 py-1 bg-purple-600/10 hover:bg-purple-600 border border-purple-500/20 hover:border-purple-500 text-purple-400 hover:text-white rounded-lg text-xs font-bold transition flex items-center gap-1 animate-fade shadow"
                  title="Log Call"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Log Call</span>
                </button>
                <button
                  onClick={() => setCollapseCalls(!collapseCalls)}
                  className="p-1 text-slate-400 hover:text-white transition"
                >
                  {collapseCalls ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4 animate-fade" />}
                </button>
              </div>
            </div>

            {callImportStatus && (
              <div
                role="status"
                className={`px-5 py-3 text-xs border-b border-white/5 ${
                  callImportStatus.type === 'success'
                    ? 'text-emerald-300 bg-emerald-500/5'
                    : callImportStatus.type === 'warning'
                    ? 'text-amber-300 bg-amber-500/5'
                    : 'text-rose-300 bg-rose-500/5'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 shrink-0" />
                  <span>{callImportStatus.message}</span>
                </div>
                {callImportStatus.errors?.length > 0 && (
                  <ul className="mt-2 ml-6 list-disc space-y-1">
                    {callImportStatus.errors.map((message, index) => <li key={`${index}-${message}`}>{message}</li>)}
                  </ul>
                )}
              </div>
            )}

            {/* Table block for Calls */}
            {!collapseCalls && (
              <div className="overflow-x-auto">
                {displayCalls.length > 0 ? (
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 bg-slate-900/50 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        <th className="py-3.5 px-5">Call Subject / Notes</th>
                        <th className="py-3.5 px-4">Customer</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4">Call Type</th>
                        <th className="py-3.5 px-5 text-right">Result Outcome</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-xs">
                      {displayCalls.map(({ call, date }) => (
                        <tr
                          key={call.id || call.callId}
                          className="hover:bg-slate-900/60 transition group"
                        >
                          {/* Subject & Notes */}
                          <td className="py-3.5 px-5">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-bold text-slate-100 text-sm group-hover:text-purple-400 transition">
                                {call.subject || 'Call Outcome Log'}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {date ? CALL_DATE_FORMAT.format(date) : 'Date unavailable'}
                              </span>
                              {call.notes && (
                                <span className="text-[11px] text-slate-400 italic">
                                  {call.notes}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Customer */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs text-slate-200 font-medium">
                              <span className="text-blue-400 font-bold">👤</span>
                              <span>{getCallCustomerName(call)}</span>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-white/5 tracking-wider">
                              {getCallCategory(call)}
                            </span>
                          </td>

                          {/* Call Type */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                              call.callType === 'INCOMING'
                                ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                : call.callType === 'OUTGOING'
                                ? 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                                : 'bg-red-500/10 text-red-400 border-red-500/20'
                            }`}>
                              {call.callType || 'OUTGOING'}
                            </span>
                          </td>

                          {/* Result Outcome */}
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2">
                              <span className="text-[10px] font-semibold bg-slate-800 text-slate-300 px-3 py-1 rounded-full border border-white/5">
                                Result: {(call.callResult || 'NONE').replace(/_/g, ' ')}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleEditCall(call);
                                }}
                                disabled={Boolean(deletingCallId)}
                                className="p-1.5 rounded-lg border border-blue-500/20 bg-blue-500/10 text-blue-400 hover:bg-blue-600 hover:text-white disabled:opacity-50 transition"
                                title="Edit call"
                                aria-label={`Edit call ${call.subject || ''}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleDeleteCall(call, e)}
                                disabled={deletingCallId === String(call.id || call.callId)}
                                className="p-1.5 rounded-lg border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-600 hover:text-white disabled:opacity-50 transition"
                                title="Delete call"
                                aria-label={`Delete call ${call.subject || ''}`}
                              >
                                {deletingCallId === String(call.id || call.callId)
                                  ? <Loader className="h-4 w-4 animate-spin" />
                                  : <Trash2 className="h-4 w-4" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="p-6 border-t border-white/5 flex flex-col items-center justify-center gap-3 text-center bg-slate-950/20">
                    <p className="text-xs text-slate-400 font-medium">
                      {isLoading ? 'Loading calls…' : activityQuery ? 'No calls match your search.' :
                        callDateScope === 'day' ? 'No calls logged for this day.' : 'No calls logged yet.'}
                    </p>
                    <button
                      onClick={handleOpenNewCall}
                      className="px-4 py-2 bg-purple-600/10 hover:bg-purple-600 border border-purple-500/20 hover:border-purple-500 text-purple-400 hover:text-white rounded-xl text-xs font-bold transition flex items-center gap-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log Call
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

      </div>

      {/* MODAL 1: LOG MEETING */}
      {editingMeeting && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isUpdatingMeeting) setEditingMeeting(null);
          }}
          className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c1220] border border-white/10 rounded-2xl w-full max-w-lg p-6 space-y-6 shadow-2xl animate-fade relative max-h-[90vh] overflow-y-auto hide-scrollbar cursor-default"
          >
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-100">Reschedule Meeting</h3>
                <p className="mt-1 text-xs text-slate-400">{editingMeeting.companyName || editingMeeting.name || 'Meeting'}</p>
              </div>
              <button type="button" onClick={() => setEditingMeeting(null)} disabled={isUpdatingMeeting}
                className="text-slate-400 hover:text-white disabled:opacity-50" aria-label="Close edit meeting dialog">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateMeeting} className="space-y-4">
              <div>
                <label htmlFor="edit-meeting-location" className="text-xs text-slate-400 font-semibold mb-1.5 block">Location</label>
                <input
                  id="edit-meeting-location"
                  type="text"
                  value={meetingUpdateForm.location}
                  onChange={(e) => setMeetingUpdateForm(prev => ({ ...prev, location: e.target.value }))}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <MeetingDateTimeField
                  label="Start"
                  value={meetingUpdateForm.startTime}
                  onChange={(startTime) => setMeetingUpdateForm(prev => ({ ...prev, startTime }))}
                />
                <MeetingDateTimeField
                  label="End"
                  value={meetingUpdateForm.endTime}
                  onChange={(endTime) => setMeetingUpdateForm(prev => ({ ...prev, endTime }))}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingMeeting(null)} disabled={isUpdatingMeeting}
                  className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50">
                  Cancel
                </button>
                <button type="submit" disabled={isUpdatingMeeting}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50">
                  {isUpdatingMeeting ? 'Rescheduling…' : 'Reschedule Meeting'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMeetingModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingMeeting) {
              setShowMeetingModal(false);
              setCompanySearch('');
              setContactSearch('');
              setSuggestedCompanies([]);
              setSuggestedContacts([]);
            }
          }}
          className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c1220] border border-white/10 rounded-2xl w-full max-w-lg p-6 space-y-6 shadow-2xl animate-fade relative max-h-[90vh] overflow-y-auto hide-scrollbar cursor-default"
          >
            
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <h3 className="text-base font-bold text-slate-100">Log Customer Meeting</h3>
              <button
                type="button"
                disabled={isSavingMeeting}
                onClick={() => {
                  setShowMeetingModal(false);
                  setCompanySearch('');
                  setContactSearch('');
                  setSuggestedCompanies([]);
                  setSuggestedContacts([]);
                }}
                className="text-slate-400 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMeeting} className="space-y-4">
              
              {/* Autocomplete Company Name */}
              <div className="relative">
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Company Name</label>
                <input
                  type="text"
                  placeholder="Type to search company..."
                  value={companySearch}
                  onChange={(e) => handleCompanyChange(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                  required
                />
                
                {suggestedCompanies.length > 0 && (
                  <ul className="absolute z-10 w-full mt-1 bg-slate-900 border border-white/10 rounded-lg max-h-40 overflow-y-auto shadow-2xl divide-y divide-white/5">
                    {suggestedCompanies.map((companyName) => (
                      <li
                        key={companyName}
                        onClick={() => selectCompany(companyName)}
                        className="px-4 py-2.5 hover:bg-slate-800 text-xs cursor-pointer text-slate-300 hover:text-white"
                      >
                        {companyName}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Autocomplete Contact Person */}
              <div className="relative">
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Contact Person Name</label>
                <input
                  type="text"
                  placeholder="Type to search contact..."
                  value={contactSearch}
                  onChange={(e) => handleContactChange(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                  required
                />

                {suggestedContacts.length > 0 && (
                  <ul className="absolute z-10 w-full mt-1 bg-slate-900 border border-white/10 rounded-lg max-h-40 overflow-y-auto shadow-2xl divide-y divide-white/5">
                    {suggestedContacts.map((c) => (
                      <li
                        key={c.id}
                        onClick={() => selectContact(c)}
                        className="px-4 py-2.5 hover:bg-slate-800 text-xs cursor-pointer text-slate-300 hover:text-white"
                      >
                        {c.contactPerson} {c.companyName ? `(${c.companyName})` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Geolocation Resolver Location */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-3">
                  <label htmlFor="meeting-location" className="text-xs font-semibold text-slate-400">Location Address</label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-300">
                    <input
                      type="checkbox"
                      checked={meetingForm.isVirtual}
                      onChange={(e) => setMeetingForm({ ...meetingForm, isVirtual: e.target.checked })}
                      className="h-4 w-4 accent-blue-600"
                    />
                    Virtual
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    id="meeting-location"
                    type="text"
                    placeholder="Auto-fills from coordinates"
                    value={meetingForm.isVirtual ? VIRTUAL_MEETING_LOCATION : meetingForm.locationName}
                    onChange={(e) => setMeetingForm({ ...meetingForm, locationName: e.target.value })}
                    className="min-w-0 flex-1 px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                    readOnly={meetingForm.isVirtual}
                    required={!meetingForm.isVirtual}
                  />
                  <button
                    type="button"
                    onClick={handleResolveLocation}
                    disabled={isResolvingLocation || meetingForm.isVirtual}
                    className="px-3 bg-blue-600/10 hover:bg-blue-600 text-blue-400 hover:text-white border border-blue-500/20 hover:border-blue-500 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition disabled:opacity-50"
                  >
                    {isResolvingLocation ? <Loader className="h-4 w-4 animate-spin text-blue-400" /> : <MapPin className="h-4 w-4" />}
                    GPS
                  </button>
                </div>
              </div>

              {/* Date times */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <MeetingDateTimeField
                  label="Start"
                  value={meetingForm.startTime}
                  onChange={(startTime) => setMeetingForm(prev => ({ ...prev, startTime }))}
                />
                <MeetingDateTimeField
                  label="End"
                  value={meetingForm.endTime}
                  onChange={(endTime) => setMeetingForm(prev => ({ ...prev, endTime }))}
                />
              </div>

              <button
                type="submit"
                disabled={isSavingMeeting}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold shadow-lg transition-all flex items-center justify-center gap-2"
              >
                {isSavingMeeting && <Loader className="h-4 w-4 animate-spin" />}
                <span>{isSavingMeeting ? 'SAVING MEETING...' : 'SAVE MEETING LOG'}</span>
              </button>

            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: LOG TASK */}
      {showTaskModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowTaskModal(false);
            }
          }}
          className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c1220] border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-6 shadow-2xl animate-fade cursor-default"
          >
            
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <h3 className="text-base font-bold text-slate-100">{taskForm.id ? 'Edit Task Log' : 'Create Task Log'}</h3>
              <button onClick={() => setShowTaskModal(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Subject</label>
                <input
                  type="text"
                  placeholder="e.g. Follow-up proposal delivery"
                  value={taskForm.subject}
                  onChange={(e) => setTaskForm({ ...taskForm, subject: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Due Date</label>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-300"
                  required
                />
              </div>

              {/* Status pills selector */}
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-2 block">Status</label>
                <div className="flex flex-wrap gap-2">
                  {['NOT_STARTED', 'IN_PROGRESS', 'WAITING_FOR_INPUT', 'DEFERRED', 'COMPLETED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setTaskForm({ ...taskForm, status: st })}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-wider transition ${
                        taskForm.status === st
                          ? 'bg-blue-600 text-white shadow'
                          : 'bg-slate-900 border border-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Priority selector */}
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-2 block">Priority</label>
                <div className="flex flex-wrap gap-2">
                  {['LOWEST', 'LOW', 'NORMAL', 'HIGH', 'HIGHEST'].map((pr) => (
                    <button
                      key={pr}
                      type="button"
                      onClick={() => setTaskForm({ ...taskForm, priority: pr })}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-wider transition ${
                        taskForm.priority === pr
                          ? 'bg-blue-600 text-white shadow'
                          : 'bg-slate-900 border border-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {pr}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-lg transition-all"
              >
                {taskForm.id ? 'UPDATE TASK LOG' : 'SAVE TASK LOG'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: DIALER DIRECTORY (Direct Phone placement select) */}
      {showDialerDirectory && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowDialerDirectory(false);
            }
          }}
          className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c1220] border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-fade cursor-default"
          >
            <div className="flex justify-between items-center border-b border-white/5 pb-3">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-1.5">
                <Phone className="h-4 text-purple-400" />
                Contact Directory Dialer
              </h3>
              <button onClick={() => setShowDialerDirectory(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search contact or phone..."
                value={dialerSearch}
                onChange={(e) => setDialerSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm text-slate-100 focus:outline-none focus:border-blue-500/50"
              />
            </div>

            <div className="max-h-60 overflow-y-auto divide-y divide-white/5 pr-1 hide-scrollbar">
              {customers
                .filter((cust) => {
                  const query = dialerSearch.toLowerCase();
                  return (
                    (cust.contactPerson && cust.contactPerson.toLowerCase().includes(query)) ||
                    (cust.companyName && cust.companyName.toLowerCase().includes(query)) ||
                    (cust.phone && cust.phone.includes(query)) ||
                    (cust.name && cust.name.toLowerCase().includes(query))
                  );
                })
                .map((cust) => (
                  <div
                    key={cust.id}
                    onClick={() => handlePlaceCall(cust)}
                    className="py-3 flex justify-between items-center cursor-pointer hover:bg-slate-900/40 px-2 rounded transition"
                  >
                    <div>
                      <h4 className="text-xs font-bold text-slate-200">{cust.contactPerson || cust.name}</h4>
                      <p className="text-[10px] text-slate-500">{cust.companyName || 'Individual'}</p>
                    </div>
                    <span className="text-[11px] font-mono text-purple-400 flex items-center gap-1 bg-purple-500/10 px-2.5 py-1 rounded-xl border border-purple-500/15">
                      <Phone className="h-3 w-3" />
                      {cust.phone || 'No phone'}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: LOG CALL RESULTS */}
      {showCallModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowCallModal(false);
              setEditingCall(null);
            }
          }}
          className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c1220] border border-white/10 rounded-2xl w-full max-w-md p-6 space-y-6 shadow-2xl animate-fade relative max-h-[90vh] overflow-y-auto hide-scrollbar cursor-default"
          >
            
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <h3 className="text-base font-bold text-slate-100 flex items-center gap-1.5">
                <Phone className="h-4 text-purple-400" />
                {editingCall ? 'Edit Call Outcome' : 'Log Call Outcome'}
              </h3>
              <button
                onClick={() => {
                  setShowCallModal(false);
                  setEditingCall(null);
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCall} className="space-y-4">
              
              {/* Customer Select dropdown / Add Customer block */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs text-slate-400 font-semibold block">Contact Profile</label>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomerForm(!showNewCustomerForm)}
                    className="text-xs text-blue-400 hover:underline flex items-center gap-1 font-semibold"
                  >
                    <Plus className="h-3 w-3" />
                    {showNewCustomerForm ? 'Cancel New Customer' : 'Add New Customer'}
                  </button>
                </div>

                {!showNewCustomerForm ? (
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Type customer name or company to search..."
                      value={contactProfileSearch}
                      onFocus={() => setShowContactProfileDropdown(true)}
                      onChange={(e) => {
                        setContactProfileSearch(e.target.value);
                        setShowContactProfileDropdown(true);
                        setCallForm(prev => ({ ...prev, customerId: '', customerName: e.target.value }));
                      }}
                      className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100 placeholder-slate-500"
                      required
                    />

                    {showContactProfileDropdown && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto hide-scrollbar text-left">
                        {/* Trigger to create new entry */}
                        <div
                          onClick={() => {
                            setShowContactProfileDropdown(false);
                            setNewCustomerForm(prev => ({
                              ...prev,
                              name: contactProfileSearch && !contactProfileSearch.startsWith('Customer #') ? contactProfileSearch : '',
                              companyName: ''
                            }));
                            setShowNewCustomerForm(true);
                          }}
                          className="p-3 hover:bg-blue-600/20 text-blue-400 text-xs font-semibold cursor-pointer border-b border-white/5"
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" />
                          <span>Add New Customer Entry: "{contactProfileSearch || 'New Customer'}"</span>
                        </div>

                        {/* Filtered customer entries */}
                        {customers
                          .filter((c) => {
                            if (!contactProfileSearch.trim()) return true;
                            const q = contactProfileSearch.toLowerCase();
                            const name = getCustomerDisplayName(c).toLowerCase();
                            const comp = getCustomerCompanyName(c).toLowerCase();
                            const phone = (c.phoneNo || c.phone || c.mobileNo || '').toLowerCase();
                            const email = (c.email || '').toLowerCase();
                            return name.includes(q) || comp.includes(q) || phone.includes(q) || email.includes(q);
                          })
                          .map((c) => {
                            const name = getCustomerDisplayName(c);
                            const comp = getCustomerCompanyName(c);
                            const phone = c.phoneNo || c.phone || c.mobileNo || '';

                            return (
                              <div
                                key={c.id}
                                onClick={() => {
                                  setCallForm({
                                    ...callForm,
                                    customerId: String(c.id),
                                    customerName: name,
                                    customerPhone: phone,
                                    subject: `Call with ${name}`
                                  });
                                  setContactProfileSearch(comp ? `${name} (${comp})` : name);
                                  setShowContactProfileDropdown(false);
                                }}
                                className="p-3 hover:bg-slate-800 text-slate-200 text-xs cursor-pointer border-b border-white/5 last:border-0 flex justify-between items-center gap-2"
                              >
                                <div>
                                  <p className="font-bold text-slate-100 text-sm">{name}</p>
                                  {comp && <p className="text-[11px] text-blue-400 font-medium">{comp}</p>}
                                </div>
                                {phone && <span className="text-[10px] text-slate-400 font-mono shrink-0">{phone}</span>}
                              </div>
                            );
                          })}

                        {customers.filter((c) => {
                          if (!contactProfileSearch.trim()) return true;
                          const q = contactProfileSearch.toLowerCase();
                          return getCustomerDisplayName(c).toLowerCase().includes(q) || getCustomerCompanyName(c).toLowerCase().includes(q);
                        }).length === 0 && (
                          <div className="p-3 text-xs text-slate-500 text-center">
                            No matching customers found
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-3 bg-slate-950/60 border border-blue-500/30 rounded-xl space-y-3 animate-fade text-left">
                    <p className="text-xs font-bold text-blue-400 border-b border-white/5 pb-1">New Customer Entry</p>
                    <div>
                      <label className="text-[10px] text-slate-400 font-semibold mb-1 block">Full Name / Contact Person *</label>
                      <input
                        type="text"
                        placeholder="e.g. Rahul Sharma"
                        value={newCustomerForm.name}
                        onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs focus:outline-none focus:border-blue-500 text-slate-100"
                        required
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-semibold mb-1 block">Company Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Apex Tech Pvt Ltd"
                        value={newCustomerForm.companyName}
                        onChange={(e) => setNewCustomerForm({ ...newCustomerForm, companyName: e.target.value })}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs focus:outline-none focus:border-blue-500 text-slate-100"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-400 font-semibold mb-1 block">Phone Number</label>
                        <input
                          type="text"
                          placeholder="+91 98765 43210"
                          value={newCustomerForm.phone}
                          onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs focus:outline-none focus:border-blue-500 text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 font-semibold mb-1 block">Email</label>
                        <input
                          type="email"
                          placeholder="rahul@apex.com"
                          value={newCustomerForm.email}
                          onChange={(e) => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs focus:outline-none focus:border-blue-500 text-slate-100"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateCustomerInModal}
                      disabled={isSavingCustomer}
                      className="w-full py-2 bg-blue-600/10 hover:bg-blue-600 text-blue-400 hover:text-white rounded-lg text-xs font-bold transition flex items-center justify-center gap-1 shadow"
                    >
                      {isSavingCustomer ? 'Saving Customer...' : 'Save & Select Customer'}
                    </button>
                  </div>
                )}
              </div>

              {/* Related To Category */}
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Related To Category</label>
                <select
                  value={callForm.relatedTo}
                  onChange={(e) => setCallForm({ ...callForm, relatedTo: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-300"
                >
                  {['SELECT_MODULE', 'LEADS', 'ACCOUNTS', 'CAMPAIGNS', 'CASES', 'INVOICES', 'LEADS_AND_DEALS', 'PRODUCTS', 'PURCHASE_ORDERS', 'QUOTES', 'VENDORS', 'REQUEST_FOR_MEETING', 'INTRODUCTORY_CALL', 'FOLLOW_UP'].map((cat) => (
                    <option key={cat} value={cat}>{cat === 'LEADS_AND_DEALS' ? 'Leads & Deals' : cat.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</option>
                  ))}
                </select>
              </div>

              {/* Call Type selector */}
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-2 block">Call Type</label>
                <div className="flex gap-2">
                  {['OUTGOING', 'INCOMING', 'MISSED'].map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setCallForm({ ...callForm, callType: tp })}
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold tracking-wider transition ${
                        callForm.callType === tp
                          ? 'bg-purple-600 text-white shadow'
                          : 'bg-slate-900 border border-white/5 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tp}
                    </button>
                  ))}
                </div>
              </div>

              {/* Call Result select */}
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Call Result Outcome</label>
                <select
                  value={callForm.callResult}
                  onChange={(e) => setCallForm({ ...callForm, callResult: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-300"
                >
                  {['NONE', 'INTERESTED', 'NOT_INTERESTED', 'NO_RESPONSE_BUSY', 'REQUESTED_MORE_INFO', 'REQUESTED_A_MAIL', 'REQUESTED_CALL_BACK', 'INVALID_NUMBER', 'MEETING_SCHEDULED', 'REFERRED_TO_OTHER'].map((res) => (
                    <option key={res} value={res}>
                      {res.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}
                    </option>
                  ))}
                </select>
              </div>

              {/* Text fields */}
              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Call Subject Title</label>
                <input
                  type="text"
                  value={callForm.subject}
                  onChange={(e) => setCallForm({ ...callForm, subject: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Outcome Description</label>
                <textarea
                  rows="2"
                  placeholder="Record summary of outcome..."
                  value={callForm.description}
                  onChange={(e) => setCallForm({ ...callForm, description: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 resize-none text-slate-100"
                ></textarea>
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1.5 block">Action Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Next call scheduled in two days"
                  value={callForm.notes}
                  onChange={(e) => setCallForm({ ...callForm, notes: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-lg bg-slate-900/60 border border-white/5 text-sm focus:outline-none focus:border-blue-500 text-slate-100"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold shadow-lg transition-all"
              >
                {editingCall ? 'UPDATE CALL RECORD' : 'LOG CALL RECORD'}
              </button>

            </form>
          </div>
        </div>
      )}

      {/* OVERLAY: MEETING CORE ACTIONS OVERLAY */}
      {showActionOverlay && selectedMeeting && (
        <div
          onClick={e => { if (e.target === e.currentTarget && !isSubmittingMom) closeMeetingActions(); }}
          className="fixed inset-0 z-50 bg-[#070b13]/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0c1220] border border-white/10 rounded-2xl w-full max-w-lg p-6 space-y-6 shadow-2xl animate-fade max-h-[90vh] overflow-y-auto hide-scrollbar cursor-default"
          >
            
            <div className="flex justify-between items-center border-b border-white/5 pb-4">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  {selectedMeeting.companyName || selectedMeeting.name || 'Client Meeting'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Contact: {selectedMeeting.contactPersonName || selectedMeeting.contactPerson || 'Unassigned'}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingMom}
                onClick={closeMeetingActions}
                className="text-slate-400 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* ACTION 1: GPS MEETING CHECK-IN */}
            <div className="bg-slate-900/40 p-4 rounded-xl border border-white/5 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-slate-200">1. On-site Check In</span>
                <button
                  onClick={handleCheckIn}
                  className="px-4 py-2 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 hover:border-emerald-500 text-emerald-400 hover:text-white rounded-xl text-[11px] font-bold transition flex items-center gap-1.5"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Punch Check In
                </button>
              </div>
              <p className="text-[11px] text-slate-500 leading-normal">
                Verifies geolocation boundary logs against scheduled meetings on database servers.
              </p>
            </div>

            {/* ACTION 2: FILE ATTACHMENTS MANAGER */}
            <div className="bg-slate-900/40 p-4 rounded-xl border border-white/5 space-y-3">
              <div className="flex justify-between items-center border-b border-white/5 pb-2">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1">
                  <Paperclip className="h-3.5 w-3.5 text-blue-400" />
                  2. Meeting Attachments
                </span>
                
                {/* Upload Trigger Input wrapper */}
                <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-semibold cursor-pointer shadow-md transition flex items-center gap-1">
                  {isUploading ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  {isUploading ? 'Uploading…' : 'Attach File'}
                  <input type="file" onChange={handleFileUpload} className="hidden" disabled={isUploading} />
                </label>
              </div>

              {attachmentStatus && (
                <p role={attachmentStatus.type === 'error' ? 'alert' : 'status'}
                  className={`text-xs ${attachmentStatus.type === 'error' ? 'text-rose-300' : 'text-emerald-300'}`}>
                  {attachmentStatus.message}
                </p>
              )}

              {/* List files */}
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {attachments.map((file, idx) => (
                  <div key={idx} className="flex justify-between items-center p-2 bg-slate-950/40 rounded border border-white/5 text-xs">
                    <span className="text-slate-300 truncate max-w-xs">{file.fileName || file.name || `Attachment #${idx+1}`}</span>
                    <a
                      href={file.fileUrl || '#'}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-400 hover:underline text-[10px] font-mono"
                    >
                      Download
                    </a>
                  </div>
                ))}
                {attachments.length === 0 && (
                  <p className="text-[11px] text-slate-500 italic py-2">No attachments uploaded for this log.</p>
                )}
              </div>
            </div>

            {/* ACTION 3: MINUTES OF MEETING FORM */}
            <div className="bg-slate-900/40 p-4 rounded-xl border border-white/5 space-y-3">
              <span className="text-xs font-bold text-slate-200 flex items-center justify-between border-b border-white/5 pb-2">
                <span className="flex items-center gap-1">
                  <FileText className="h-3.5 w-3.5 text-indigo-400" />
                  3. Fill Minutes of Meeting (MOM)
                </span>
                {selectedActivity?.isMomCompleted && (
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    MOM Submitted ✓
                  </span>
                )}
              </span>

              {selectedActivity?.isMomCompleted && !selectedActivity.moms.length ? (
                <p className="text-xs text-slate-400">The meeting has a saved MOM. Its details aren’t available in this account’s activity.</p>
              ) : !showMomForm ? (
                <button
                  onClick={() => setShowMomForm(true)}
                  className="w-full py-2 bg-indigo-600/10 hover:bg-indigo-600 border border-indigo-500/20 hover:border-indigo-500 text-indigo-400 hover:text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow"
                >
                  <FileText className="h-4 w-4" />
                  {selectedActivity?.isMomCompleted ? 'Update MOM Details' : 'Fill MOM Details'}
                </button>
              ) : (
                <form onSubmit={handleMOMSubmit} className="space-y-4 animate-fade text-left">
                  
                  {/* Section: Pitch Details */}
                  <div className="space-y-2.5">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-indigo-400 border-b border-white/5 pb-1">
                      Pitch Details
                    </div>
                    
                    {/* Pitched Products Checklist */}
                    <div>
                      <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Pitched Products</label>
                      <div className="grid grid-cols-2 gap-1.5 bg-slate-950/60 p-2.5 rounded-lg border border-white/5 max-h-24 overflow-y-auto hide-scrollbar">
                        {productsCatalog.map((prod, idx) => {
                          const label = prod.name || prod.label || prod;
                          const isChecked = momForm.productsPitched.includes(label);
                          return (
                            <label key={idx} className="flex items-center gap-1.5 text-[10px] text-slate-300 hover:text-white cursor-pointer select-none transition">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleMOMProductCheck(label)}
                                className="rounded bg-slate-900 border-white/10 text-indigo-600 focus:ring-0 h-3.5 w-3.5"
                              />
                              {label}
                            </label>
                        );
                        })}
                        {productsCatalog.length === 0 && (
                          <p className="text-[9px] text-slate-500 italic col-span-2">No products available</p>
                        )}
                      </div>
                    </div>

                    {/* Budget & Timeline */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Budget</label>
                        <input
                          type="text"
                          placeholder="e.g. 1-5 Cr"
                          value={momForm.budget}
                          onChange={(e) => setMomForm({ ...momForm, budget: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Timeline</label>
                        <select
                          value={momForm.timeline}
                          onChange={(e) => setMomForm({ ...momForm, timeline: e.target.value })}
                          className="w-full px-2 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 transition"
                        >
                          <option value="0-3 Months">0-3 Months</option>
                          <option value="3-6 Months">3-6 Months</option>
                          <option value="6 Months">6 Months</option>
                          <option value="6-12 Months">6-12 Months</option>
                          <option value="12 Months+">12 Months+</option>
                        </select>
                      </div>
                    </div>

                    {/* Lead Type & Interested flag */}
                    <div className="grid grid-cols-2 gap-2 items-center">
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Lead Type</label>
                        <select
                          value={momForm.leadType}
                          onChange={(e) => setMomForm({ ...momForm, leadType: e.target.value })}
                          className="w-full px-2 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 transition"
                        >
                          <option value="Cold">Cold</option>
                          <option value="Warm">Warm</option>
                          <option value="Hot">Hot</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-1.5 mt-4">
                        <input
                          type="checkbox"
                          id="momIsInterested"
                          checked={momForm.isInterested}
                          onChange={(e) => setMomForm({ ...momForm, isInterested: e.target.checked })}
                          className="rounded bg-slate-950 border-white/10 text-indigo-600 focus:ring-0 h-3.5 w-3.5 cursor-pointer"
                        />
                        <label htmlFor="momIsInterested" className="text-[11px] text-slate-300 cursor-pointer select-none font-semibold">
                          Client Interested?
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Section: Competition & History */}
                  <div className="space-y-2.5 pt-1">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-indigo-400 border-b border-white/5 pb-1">
                      Competition & History
                    </div>

                    {/* Competitors & Blockers */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Competitors</label>
                        <input
                          type="text"
                          placeholder="e.g. Tata Tech, LexCorp"
                          value={momForm.competitorsMentioned}
                          onChange={(e) => setMomForm({ ...momForm, competitorsMentioned: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Blockers</label>
                        <input
                          type="text"
                          placeholder="e.g. Legal team approval"
                          value={momForm.currentBlockers}
                          onChange={(e) => setMomForm({ ...momForm, currentBlockers: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        />
                      </div>
                    </div>

                    {/* Pitched To & Pitched By */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Pitched To Whom</label>
                        <input
                          type="text"
                          placeholder="Contact person"
                          value={momForm.pitchedToWhom}
                          onChange={(e) => setMomForm({ ...momForm, pitchedToWhom: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Pitched By Whom</label>
                        <input
                          type="text"
                          placeholder="Sales rep name"
                          value={momForm.pitchedByWhom}
                          onChange={(e) => setMomForm({ ...momForm, pitchedByWhom: e.target.value })}
                          className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-200 focus:outline-none focus:border-indigo-500 transition"
                        />
                      </div>
                    </div>

                    {/* Already pitched */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        id="momAlreadyPitched"
                        checked={momForm.alreadyPitchedToOrg}
                        onChange={(e) => setMomForm({ ...momForm, alreadyPitchedToOrg: e.target.checked })}
                        className="rounded bg-slate-950 border-white/10 text-indigo-600 focus:ring-0 h-3.5 w-3.5 cursor-pointer"
                      />
                      <label htmlFor="momAlreadyPitched" className="text-[11px] text-slate-300 cursor-pointer select-none font-semibold">
                        Already Pitched to Organization?
                      </label>
                    </div>
                  </div>

                  {/* Section: Outcome & Notes */}
                  <div className="space-y-2.5 pt-1">
                    <div className="text-[10px] uppercase font-bold tracking-wider text-indigo-400 border-b border-white/5 pb-1">
                      Outcome & Notes
                    </div>

                    {/* Next step & Follow Up */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Next Step</label>
                        <select
                          value={momForm.nextStep}
                          onChange={(e) => setMomForm({ ...momForm, nextStep: e.target.value })}
                          className="w-full px-2 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 transition"
                        >
                          <option value="Technical Discussion">Technical Discussion</option>
                          <option value="RFP">RFP</option>
                          <option value="Demo">Demo</option>
                          <option value="POC Request">POC Request</option>
                          <option value="Proposal">Proposal</option>
                          <option value="Negotiations">Negotiations</option>
                          <option value="Closure">Closure</option>
                          <option value="Won">Won</option>
                          <option value="Lost">Lost</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400 font-semibold mb-1 block">Follow Up Date</label>
                        <input
                          type="date"
                          value={momForm.followUpDate}
                          onChange={(e) => setMomForm({ ...momForm, followUpDate: e.target.value })}
                          className="w-full px-2 py-1.5 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-300 focus:outline-none focus:border-indigo-500 transition [&::-webkit-calendar-picker-indicator]:invert [&::-webkit-calendar-picker-indicator]:brightness-150 cursor-pointer"
                          style={{ colorScheme: 'dark' }}
                        />
                      </div>
                    </div>

                    {/* Notes text area */}
                    <div>
                      <label className="text-[11px] text-slate-400 font-semibold mb-1 block">MOM Discussion Summary</label>
                      <textarea
                        rows="3"
                        placeholder="Type meeting discussion summary, decisions, next steps..."
                        value={momNotes}
                        onChange={(e) => setMomNotes(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-slate-950 border border-white/5 text-[11px] text-slate-100 focus:outline-none focus:border-indigo-500 resize-none transition"
                        required
                      ></textarea>
                    </div>
                  </div>

                  <div>
                    <button
                      type="submit"
                      disabled={isSubmittingMom}
                      className="w-full rounded-lg bg-indigo-600 py-2.5 text-xs font-bold text-white shadow-md transition-all hover:bg-indigo-500 hover:shadow-lg disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {isSubmittingMom && <Loader className="h-4 w-4 animate-spin" />}
                      <span>{isSubmittingMom ? 'SUBMITTING MOM...' : 'SUBMIT MOM DETAILS'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>

          </div>
        </div>
      )}

      {showRescheduleModal && selectedMeeting && (
        <div
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !isRescheduling) {
              setShowRescheduleModal(false);
              setRescheduleError('');
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#070b13]/90 p-4 backdrop-blur-sm"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reschedule-meeting-title"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md space-y-5 rounded-2xl border border-white/10 bg-[#0c1220] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <div>
                <h3 id="reschedule-meeting-title" className="text-base font-bold text-slate-100">Reschedule Meeting</h3>
                <p className="mt-1 text-xs text-slate-400">
                  {selectedMeeting.companyName || selectedMeeting.name || selectedMeeting.customerName || 'Client Meeting'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowRescheduleModal(false);
                  setRescheduleError('');
                }}
                disabled={isRescheduling}
                aria-label="Close reschedule meeting"
                className="text-slate-400 hover:text-white disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRescheduleMeeting} className="space-y-4">
              <div>
                <label htmlFor="reschedule-meeting-time" className="mb-1.5 block text-xs font-semibold text-slate-400">
                  New Date and Time
                </label>
                <input
                  id="reschedule-meeting-time"
                  type="datetime-local"
                  value={rescheduleForm.scheduledAt}
                  min={formatDateTimeLocal(new Date())}
                  onChange={(event) => {
                    setRescheduleForm(previous => ({ ...previous, scheduledAt: event.target.value }));
                    setRescheduleError('');
                  }}
                  required
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                  style={{ colorScheme: 'dark' }}
                />
              </div>

              <div>
                <label htmlFor="reschedule-meeting-type" className="mb-1.5 block text-xs font-semibold text-slate-400">
                  Meeting Type
                </label>
                <input
                  id="reschedule-meeting-type"
                  type="text"
                  value={rescheduleForm.meetingType}
                  onChange={(event) => setRescheduleForm(previous => ({ ...previous, meetingType: event.target.value }))}
                  required
                  className="w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-sm text-slate-100 focus:border-blue-500 focus:outline-none"
                />
              </div>

              {rescheduleError && (
                <p role="alert" className="text-xs text-rose-300">{rescheduleError}</p>
              )}

              <button
                type="submit"
                disabled={isRescheduling}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-xs font-semibold text-white shadow-lg transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRescheduling && <Loader className="h-4 w-4 animate-spin" />}
                {isRescheduling ? 'RESCHEDULING…' : 'CONFIRM RESCHEDULE'}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

function getCallDateObject(call) {
  for (const value of [call.callDate, call.call_date, call.callStartTime, call.call_start_time,
    call.callTime, call.call_time, call.date, call.startTime, call.createdDate, call.createdAt,
    call.created_at, call.timestamp, call.dueDate]) {
    const date = activityDate(value);
    if (date) return date;
  }
  return null;
}

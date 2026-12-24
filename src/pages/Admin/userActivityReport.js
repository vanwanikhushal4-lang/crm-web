import {
  getAllCustomerDetails, getAllLeads, getAllMeetingLogs, getAllMomDetails,
  getCalls, getCompanies, getAllProducts, getPlannedMeetingsByUserId,
} from '../../api/apiFunctions/Login/Login_api_function';
import { fetchAllMeetingCheckIns } from '../../api/Admin/SalesActivityDaily';
import { buildMeetingActivities, buildProductNameLookup, getSavedMomFields, savedMomId } from '../../components/common/meetingActivity';

const timeZone = 'Asia/Kolkata';
const dateKeyFormat = new Intl.DateTimeFormat('en-CA', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });
const dateLabelFormat = new Intl.DateTimeFormat('en-IN', { timeZone, day: '2-digit', month: 'short', year: 'numeric' });
const timeLabelFormat = new Intl.DateTimeFormat('en-IN', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true });
const STAGES = [
  ['Intro', ['1', '2', 'new', 'new lead', 'intro', 'introduction', 'initial contact', 'contacted']],
  ['Demo / Qualified', ['3', 'demo', 'qualified']],
  ['Technical Discussion', ['tech discussion', 'technical discussion']],
  ['POC Request', ['poc', 'poc request']],
  ['RFP', ['rfp', 'request for proposal']],
  ['Proposal', ['4', 'proposal', 'proposal sent']],
  ['Negotiation', ['5', 'negotiation', 'negotiations']],
  ['Closure', ['closure']],
  ['Won', ['6', 'won', 'closed won']],
];
const stageByKey = new Map(STAGES.flatMap(([label, keys], rank) => keys.map(key => [key, { label, rank }])));

const id = (value) => String(value?.id ?? value?.userId ?? value ?? '').trim();
const customerId = record => id(record?.customerId ?? record?.customer_id ?? record?.accountId ?? record?.account_id ?? record?.customer?.id);
const owner = record => id(record?.userId ?? record?.user_id ?? record?.salesman_id ?? record?.salesmanId ??
  record?.salesPersonId ?? record?.salespersonId ?? record?.salesManagerId ?? record?.user ??
  record?.createdById ?? record?.createdBy ?? record?.assignedToId ?? record?.assignedTo);
const momStage = mom => mom.outcome?.next_step || mom.next_step || mom.nextStep;
const leadStage = lead => lead.stage || lead.leadStage || lead.stageId || lead.status;
const stage = value => stageByKey.get(String(value ?? '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' '));
const display = value => Array.isArray(value) ? value.join(', ') : String(value ?? '').trim();
const label = value => String(value ?? '').trim().replace(/_/g, ' ').replace(/\b[A-Z]{4,}\b/g, word => word[0] + word.slice(1).toLowerCase());
const sortRecent = rows => rows.sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity));

function reportDate(...values) {
  for (const value of values) {
    if (!value) continue;
    let source = value;
    if (typeof value === 'string') {
      source = value.trim().replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T');
      if (/^\d{4}-\d{2}-\d{2}$/.test(source)) source += 'T00:00:00+05:30';
      else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(source)) source += '+05:30';
    }
    const date = new Date(source);
    if (!Number.isNaN(date.getTime())) return date;
  }
  return null;
}

export const reportDateKey = date => date ? dateKeyFormat.format(date) : '';
export const reportDateLabel = date => date ? dateLabelFormat.format(date) : 'Undated';
const timeLabel = date => date ? timeLabelFormat.format(date) : '';
const created = record => reportDate(record.createdAt, record.createdDate, record.created_at, record.date);
const inPeriod = (date, period) => !period.from || (date && reportDateKey(date) >= period.from && reportDateKey(date) <= period.to);
export const periodLabel = period => period.from
  ? [period.from, period.to].map(value => reportDateLabel(reportDate(value))).join(' to ')
  : 'All time';

async function loadList(name, load) {
  try {
    const response = await load();
    const list = [response, response?.data, response?.response, response?.data?.content, response?.data?.data, response?.content].find(Array.isArray);
    if (!list) throw new Error('Unrecognized list response');
    return list.filter(Boolean);
  } catch (cause) {
    throw new Error('Could not load ' + name + '. Please try again.', { cause });
  }
}

const contactName = record => [record?.firstName || record?.firstname, record?.lastName || record?.lastname].filter(Boolean).join(' ');
const distinct = values => [...new Set(values.filter(Boolean))];
const companyOf = record => record?.companyName || record?.company || record?.accountName;

export async function loadUserActivityReport(user, period) {
  const repId = id(user.id);
  const [leads, logs, moms, calls, customers, companies, checkIns, products] = await Promise.all([
    loadList('leads', getAllLeads), loadList('meeting logs', getAllMeetingLogs),
    loadList('meeting minutes', getAllMomDetails), loadList('calls', getCalls),
    loadList('customers', getAllCustomerDetails), loadList('companies', getCompanies),
    loadList('meeting check-ins', fetchAllMeetingCheckIns),
    getAllProducts().catch(() => null),
  ]);
  const productNames = buildProductNameLookup(products);
  const now = new Date();
  const companiesById = new Map(companies.map(company => [id(company.id), company.name]));
  const customerDetails = customers.map(customer => ({
    ...customer,
    companyName: companyOf(customer) || companiesById.get(id(customer.companyId)),
  }));
  const customersById = new Map(customerDetails.map(customer => [id(customer.id ?? customer.customerId), customer]));
  const account = record => companyOf(record) || customersById.get(customerId(record))?.companyName || record?.customerName || '';
  const contact = record => record?.contactName || record?.contactPersonName || record?.contactPerson ||
    contactName(record) || contactName(customersById.get(customerId(record)));

  const ownedLeads = leads.filter(lead => [
    id(lead.createdBy ?? lead.createdById),
    id(lead.assignedToId ?? lead.assignedTo),
    owner(lead),
  ].includes(repId));
  const leadRows = ownedLeads.map(lead => ({
    date: created(lead),
    company: account(lead),
    contact: contact(lead),
    stage: stage(leadStage(lead))?.label || label(leadStage(lead)),
    value: display(lead.dealValue),
    product: display(lead.product),
    close: reportDate(lead.expectedCloseDate),
    notes: lead.notes,
  })).filter(lead => inPeriod(lead.date, period));

  const ownersByMom = new Map();
  for (const log of logs) {
    const momId = savedMomId(log);
    if (!momId) continue;
    const users = ownersByMom.get(momId) || new Set();
    if (owner(log)) users.add(owner(log));
    ownersByMom.set(momId, users);
  }
  const momOwner = mom => {
    const linkedOwners = ownersByMom.get(id(mom.id ?? mom.momId));
    return owner(mom) || (linkedOwners?.size === 1 ? [...linkedOwners][0] : '');
  };
  const ownedMoms = moms.filter(mom => momOwner(mom) === repId);
  const ownedLogs = logs.filter(log => owner(log) === repId);
  const ownedCheckIns = checkIns.filter(checkIn => owner(checkIn) === repId);
  const checkInByMeeting = new Map(ownedCheckIns.map(checkIn => [id(checkIn.meetingId), checkIn]));
  const linkedCheckIns = new Set();
  const meetingRows = buildMeetingActivities(ownedLogs, ownedMoms, customerDetails).map(activity => {
    const meeting = activity.meeting;
    const mom = activity.moms[0]?.mom;
    const plannedIds = distinct([
      ...(activity.plannedIds || []),
      ...activity.moms.flatMap(item => Array.isArray(item.mom.meetingIds) ? item.mom.meetingIds.map(id) : []),
    ]);
    const checkedInId = plannedIds.find(key => checkInByMeeting.has(key));
    if (checkedInId) linkedCheckIns.add(checkedInId);
    const explicitStatus = String(meeting?.status || meeting?.meetingStatus || '').toLowerCase();
    const date = reportDate(meeting?.startTime, meeting?.start_time, meeting?.meetingDate, meeting?.meeting_date,
      meeting?.scheduledDate, mom?.meetingDate, mom?.createdAt, activity.date);
    return {
      date,
      cancelled: /cancel|reschedul/.test(explicitStatus),
      status: activity.isMomCompleted ? 'MOM saved'
        : /^(complete(d)?|held|done)$/.test(explicitStatus) ? 'Completed'
          : checkedInId ? 'Checked in' : 'Past log',
      company: activity.company,
      contact: activity.contact,
      location: meeting?.locationName || meeting?.location || meeting?.companyAddress,
      time: timeLabel(reportDate(meeting?.startTime, meeting?.start_time)),
      endTime: timeLabel(reportDate(meeting?.endTime, meeting?.end_time)),
      minutes: activity.moms.map(item => getSavedMomFields(item.mom, productNames)),
    };
  });

  const standaloneCheckIns = [...checkInByMeeting].filter(([key]) => key && !linkedCheckIns.has(key));
  if (standaloneCheckIns.length) {
    const planned = await loadList('planned meeting details', () => getPlannedMeetingsByUserId(repId)).catch(() => []);
    const plannedById = new Map(planned.map(meeting => [id(meeting.id ?? meeting.meetingId), meeting]));
    for (const [key, checkIn] of standaloneCheckIns) {
      const meeting = plannedById.get(key);
      const date = reportDate(checkIn.checkInTime, meeting?.startTime, meeting?.scheduledDate);
      meetingRows.push({
        date, status: 'Checked in', company: account(meeting) || 'Planned meeting #' + key,
        contact: contact(meeting), location: meeting?.locationName || meeting?.location,
        time: timeLabel(date), minutes: [],
      });
    }
  }

  const meetings = meetingRows.filter(meeting => !meeting.cancelled && (!meeting.date || meeting.date <= now) && inPeriod(meeting.date, period));
  const callRows = calls.filter(call => owner(call) === repId).map(call => ({
    date: reportDate(call.callDate, call.call_date, call.callStartTime, call.callTime, created(call)),
    time: timeLabel(reportDate(call.callStartTime, call.callTime)),
    company: account(call),
    contact: contact(call),
    type: label(call.callType || call.type),
    outcome: label(call.callResult || call.outcome || call.status),
    duration: call.callDurationMinutes,
    subject: call.subject,
    details: distinct([call.description, call.notes]).join('\n'),
  })).filter(call => inPeriod(call.date, period));

  const momSnapshots = moms.map(mom => ({
    accountId: customerId(mom),
    ownerId: momOwner(mom),
    date: created(mom),
    company: account(mom),
    contact: contact(mom),
    stage: stage(momStage(mom)),
  })).filter(row => row.stage);
  const lastByAccount = new Map();
  const advances = [];
  for (const current of momSnapshots.filter(row => row.accountId && row.date).sort((a, b) => a.date - b.date)) {
    const previous = lastByAccount.get(current.accountId);
    lastByAccount.set(current.accountId, current);
    if (previous && current.date > previous.date && current.stage.rank > previous.stage.rank &&
        current.ownerId === repId && inPeriod(current.date, period)) {
      advances.push({ ...current, previous });
    }
  }

  const leadMilestones = ownedLeads.map(lead => ({
    date: reportDate(lead.updatedAt, lead.updatedDate, lead.updated_at, created(lead)),
    company: account(lead), contact: contact(lead), stage: stage(leadStage(lead)), source: 'Lead record updated',
  })).filter(row => row.stage?.rank > 0 && inPeriod(row.date, period));
  const customerMilestones = new Map();
  for (const row of sortRecent(momSnapshots.filter(item => item.ownerId === repId && inPeriod(item.date, period)))) {
    const key = row.accountId || JSON.stringify([row.company, row.contact, row.date]);
    if (!customerMilestones.has(key)) customerMilestones.set(key, { ...row, source: 'MOM next step saved' });
  }
  const milestones = [...leadMilestones, ...[...customerMilestones.values()].filter(row => row.stage.rank > 0)];

  return {
    user, period, generatedAt: now,
    leads: sortRecent(leadRows), meetings: sortRecent(meetings), calls: sortRecent(callRows),
    advances: sortRecent(advances), milestones: sortRecent(milestones),
  };
}

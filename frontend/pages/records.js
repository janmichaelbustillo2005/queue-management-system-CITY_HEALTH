import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from '../context/AuthContext';
import SiteFrame from '../components/SiteFrame';
import RecordsFilters from '../components/RecordsFilters';
import { recordsButtonClass, recordsPagination, recordsTable } from '../components/RecordsTable';
import { API_BASE_URL, request } from '../lib/api';
import { cleanRecordFilters, recordsQuery } from '../lib/recordsFilters';
import { SERVICE_FILTER_OPTIONS } from '../lib/services';

const PAGE_SIZE = 20;
const SERVICE_OPTIONS = SERVICE_FILTER_OPTIONS;
const EMPTY_RESULT = { rows: [], total: 0 };
// A failed request is never shown as an empty result; this names what failed.
function describeRecordsError(message) {
  if (/failed to fetch|networkerror|load failed|cannot reach the api/i.test(message)) return { title: 'Records API unreachable', advice: 'The browser could not connect to the backend server. Check that it is running, then retry.' };
  if (/records storage unavailable/i.test(message)) return { title: 'Records storage unavailable', advice: 'The backend answered, but its Records database function is not available.' };
  return { title: 'Records could not be loaded', advice: 'No results are shown because the request failed.' };
}

const patientColumns = [['patient_name','Patient'],['queue_number','Ticket'],['service_type','Service'],['doctor','Assigned doctor'],['priority_score','Priority score'],['status','Status'],['created_at','Registered'],['called_at','Called'],['consultation_started_at','Consultation started'],['completed_at','Completed / cancelled']];
const unservedColumns = [['queue_number','Ticket'],['patient_name','Patient'],['service_type','Service'],['doctor','Assigned doctor'],['created_at','Registered'],['status','Current status'],['classification_label','Service outcome'],['cancellation_reason','Cancellation reason']];
const identityColumns = [['id','Account / staff ID'],['display_name','Display name'],['role','Stored role'],['position','Position'],['doctor','Assigned doctor / counter'],['account_status','Account status'],['online','Presence'],['authenticated','Authentication'],['last_login','Last login'],['last_seen','Last seen'],['created_at','Account created']];
const activityColumns = [['account','Account'],['event','Activity'],['occurred_at','Time']];
const CATEGORIES = [['patients','Patient Records'],['staff','Staff Records']];
// The former User Accounts category duplicated Staff Records (same rows, filters and Activity
// action); an old /records?category=accounts link opens Staff Records instead.
const LEGACY_CATEGORIES = { accounts:'staff' };
export default function RecordsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const requested = router.query.category;
  const legacyTarget = typeof requested==='string' ? LEGACY_CATEGORIES[requested] : undefined;
  const category = CATEGORIES.some(([key])=>key===requested) ? requested : legacyTarget || 'patients';
  // Draft (controls), applied filters and page all belong to one category, so a
  // category switch starts clean without sending the previous category's filters.
  const [draftState,setDraftState] = useState({ category:null, values:{} });
  const [view,setView] = useState({ category:null, applied:{}, page:1 });
  const draft = draftState.category===category ? draftState.values : {};
  const current = view.category===category ? view : { category, applied:{}, page:1 };
  const requestPath = `/records/${category}?${recordsQuery(category,current.applied,current.page,PAGE_SIZE)}`;
  const loadedPath = useRef('');
  const [data,setData] = useState(EMPTY_RESULT);
  const [busy,setBusy] = useState(true);
  const [error,setError] = useState('');
  const [detail,setDetail] = useState(null);
  const [refresh,setRefresh] = useState(0);
  const [visitView,setVisitView] = useState('records');
  const [reportDraft,setReportDraft] = useState(null);
  const [reportQuery,setReportQuery] = useState(null);
  const manilaToday = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const selectedReport = reportDraft || {date:manilaToday,classification:'all_unserved',search:'',service:'',doctor:'',status:''};
  const reportPath = reportQuery ? `/records/patients/unserved?${new URLSearchParams({...reportQuery,page:String(current.page),limit:String(PAGE_SIZE)}).toString()}` : '';
  useEffect(() => { if (!loading && user?.role!=='superadmin') router.replace('/login'); },[loading,user,router]);
  useEffect(() => { if (!loading && user?.role==='superadmin' && legacyTarget) router.replace(`/records?category=${legacyTarget}`); },[loading,user,router,legacyTarget]);
  useEffect(() => { setDetail(null); },[category]);
  useEffect(() => {
    if (user?.role!=='superadmin') return;
    let stale=false;
    if (category==='patients' && visitView==='unserved') {
      if (!reportQuery) return;
      setBusy(true);setError('');
      if(loadedPath.current!==reportPath)setData(EMPTY_RESULT);
      request(`/records/patients/unserved?${new URLSearchParams({...reportQuery,page:String(current.page),limit:String(PAGE_SIZE)}).toString()}`).then(result=>{
        if(result?.error) throw new Error(result.error);
        if(!Array.isArray(result?.rows)||!result?.totals) throw new Error('The server returned an unexpected report response.');
        if(stale)return; loadedPath.current=reportPath; setData(result);
      }).catch(err=>{if(stale)return;loadedPath.current='';setData(EMPTY_RESULT);setError(err.message||'Request failed');}).finally(()=>{if(!stale)setBusy(false);});
      return ()=>{stale=true;};
    }
    setBusy(true);setError('');
    // A refresh keeps the rows on screen; a new query clears them first.
    if (loadedPath.current!==requestPath) setData(EMPTY_RESULT);
    request(requestPath).then(result => {
      if (result?.error) throw new Error(result.error);
      if (!Array.isArray(result?.rows)) throw new Error('The server returned an unexpected records response.');
      if (stale) return;
      loadedPath.current=requestPath; setData(result);
    }).catch(err => { if (stale) return; loadedPath.current=''; setData(EMPTY_RESULT); setError(err.message || 'Request failed'); }).finally(() => { if (!stale) setBusy(false); });
    return () => { stale=true; };
  },[user,requestPath,refresh,visitView,reportQuery,current.page,reportPath]);
  useEffect(() => {
    if (user?.role!=='superadmin') return;
    const timer=setInterval(() => setRefresh(value=>value+1),30000);
    return () => clearInterval(timer);
  },[user]);
  async function inspect(row, detailPage=1) {
    setDetail({title:category==='patients' ? 'Stored ticket' : 'Login / logout activity',busy:true});
    try {
      const path=category==='patients' ? `/records/patients?visit=${encodeURIComponent(row.id)}` : `/records/activity?account=${encodeURIComponent(row.id)}&limit=20&page=${detailPage}`;
      const result=await request(path);
      if (result?.error) throw new Error(result.error);
      setDetail({title:category==='patients' ? 'Stored ticket' : 'Login / logout activity',rows:result.rows,total:result.total,patient:category==='patients',account:row.id,page:detailPage});
    } catch(err) { setDetail({title:'Details',error:err.message}); }
  }
  const changeDraft = (key,value) => setDraftState(state => ({ category, values:{ ...(state.category===category ? state.values : {}), [key]:value } }));
  // Apply always re-runs the search, even when the filters are unchanged.
  const applyFilters = () => { setView({ category, applied:cleanRecordFilters(category,draft), page:1 }); setRefresh(value=>value+1); };
  const applyReport = () => {setView({category,applied:{},page:1});setReportQuery({...selectedReport});setRefresh(value=>value+1);};
  const resetFilters = () => { setDraftState({ category, values:{} }); setView({ category, applied:{}, page:1 }); if(category==='patients'&&visitView==='unserved'){setReportDraft(null);setReportQuery(null);} setRefresh(value=>value+1); };
  const removeFilter = key => {
    const { [key]:_applied, ...applied } = current.applied, { [key]:_draft, ...values } = draft;
    setView({ category, applied, page:1 }); setDraftState({ category, values });
  };
  const goToPage = page => setView({ ...current, page });
  const filtered = Object.keys(current.applied).length>0;
  const columns=category==='patients' ? (visitView==='unserved'?unservedColumns:patientColumns) : identityColumns;
  const categoryLabel=CATEGORIES.find(([key])=>key===category)[1];
  const rowAction=category==='patients'
    ? { heading:'Details', label:'Retrieve ticket', icon:'fas fa-ticket-alt', onClick:row=>inspect(row) }
    : { heading:'Details', label:'Activity', icon:'fas fa-history', onClick:row=>inspect(row) };
  const failure = error ? describeRecordsError(error) : null;
  if (loading || user?.role!=='superadmin') return <div role="status">Loading authorized records…</div>;
  return <SiteFrame>
    <div className="w-full min-w-0 max-w-7xl mx-auto px-3 space-y-4">
      <nav aria-label="Records categories" className="flex flex-wrap gap-2">{CATEGORIES.map(([key,label])=><button key={key} aria-current={category===key?'page':undefined} className={`px-4 py-2 rounded ${category===key?'brand-button':'bg-white border brand-border'}`} onClick={()=>router.push(`/records?category=${key}`)}>{label}</button>)}</nav>
      {category==='patients'&&<nav aria-label="Patient record views" className="flex flex-wrap gap-2"><button type="button" aria-pressed={visitView==='records'} className={`px-4 py-2 rounded ${visitView==='records'?'brand-button':'bg-white border brand-border'}`} onClick={()=>setVisitView('records')}>All Visits</button><button type="button" aria-pressed={visitView==='unserved'} className={`px-4 py-2 rounded ${visitView==='unserved'?'brand-button':'bg-white border brand-border'}`} onClick={()=>{setVisitView('unserved');if(!reportQuery)setReportQuery({...selectedReport});}}>Unserved Patients</button></nav>}
      <p className="text-sm brand-text-muted">{category==='patients' ? visitView==='unserved'?'Select a registration date to review retained visit outcomes. Active visits today remain provisional; classifications use recorded timestamps in Manila time.':'Each row is a stored visit and its ticket history. The current schema has no separate patient profile; this read-only view creates no duplicate identities or visits.' : 'Each staff record is the staff member\'s existing user account. Presence expires after 75 seconds; account status, authentication and counter availability are separate. Account disabling and account creation dates are not stored in the current schema.'}</p>
      {category==='patients'&&visitView==='unserved'?<section aria-label="Unserved patient filters" className="bg-white rounded shadow p-3"><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm">Registration date<input aria-label="Registration date" className="block w-full border rounded p-2" type="date" value={selectedReport.date} onChange={e=>setReportDraft({...selectedReport,date:e.target.value})}/></label><label className="text-sm">Search patient or ticket<input aria-label="Search patient or ticket" className="block w-full border rounded p-2" type="search" maxLength={100} value={selectedReport.search} onChange={e=>setReportDraft({...selectedReport,search:e.target.value})}/></label><label className="text-sm">Outcome<select aria-label="Outcome" className="block w-full border rounded p-2" value={selectedReport.classification} onChange={e=>setReportDraft({...selectedReport,classification:e.target.value})}><option value="all_unserved">All Unserved</option><option value="not_confirmed">Not Confirmed</option><option value="not_called">Not Called</option><option value="consultation_not_started">Consultation Not Started</option><option value="cancelled_before_consultation">Cancelled Before Consultation</option><option value="incomplete_consultation">Incomplete Consultation</option><option value="currently_waiting">Currently Waiting</option><option value="undetermined">Undetermined Outcome</option><option value="all_outcomes">All Outcomes</option></select></label><label className="text-sm">Healthcare service<select aria-label="Healthcare service" className="block w-full border rounded p-2" value={selectedReport.service} onChange={e=>setReportDraft({...selectedReport,service:e.target.value})}><option value="">All services</option>{SERVICE_OPTIONS.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label><label className="text-sm">Assigned doctor<select aria-label="Assigned doctor" className="block w-full border rounded p-2" value={selectedReport.doctor} onChange={e=>setReportDraft({...selectedReport,doctor:e.target.value})}><option value="">All doctors</option>{['Doctor 1','Doctor 2','Doctor 3'].map(name=><option key={name} value={name}>{name}</option>)}</select></label><label className="text-sm">Current status<select aria-label="Current status" className="block w-full border rounded p-2" value={selectedReport.status} onChange={e=>setReportDraft({...selectedReport,status:e.target.value})}><option value="">All statuses</option><option value="waiting">Waiting</option><option value="serving">Being served</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label></div><div className="flex flex-wrap gap-2 mt-3"><button type="button" className={recordsButtonClass} onClick={applyReport}>Apply filters</button><button type="button" className={recordsButtonClass} onClick={resetFilters}>Reset</button><button type="button" className={recordsButtonClass} onClick={async()=>{const params=new URLSearchParams({...reportQuery,page:'1',limit:'100'});const token=localStorage.getItem('city_health_token');const response=await fetch(`${API_BASE_URL}/records/patients/unserved/export?${params}`,{headers:token?{Authorization:`Bearer ${token}`}:{}});if(!response.ok){setError('Export could not be downloaded.');return;}const blob=await response.blob();const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=`unserved-visits_${reportQuery.date}.csv`;anchor.click();URL.revokeObjectURL(url);}} disabled={!reportQuery}>Export CSV</button></div></section>:<RecordsFilters key={category} category={category} draft={draft} applied={current.applied}
        onChange={changeDraft} onApply={applyFilters} onReset={resetFilters} onRemove={removeFilter}/>}
      {category==='patients'&&visitView==='unserved'&&data.totals&&<section aria-label="Visit summary" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">{[['Total Registered Visits',data.totals.total_registered_visits],['Completed Visits',data.totals.completed_visits],['Unserved Visits',data.totals.unserved_visits],['Incomplete Consultations',data.totals.incomplete_consultations],...(data.totals.currently_waiting==null?[]:[['Currently Waiting',data.totals.currently_waiting]]),['Undetermined Outcomes',data.totals.undetermined_outcomes]].map(([label,value])=><article key={label} className="bg-white rounded shadow p-3"><h2 className="text-xs font-medium brand-text-muted m-0">{label}</h2><p className="text-2xl font-semibold mt-1 mb-0" aria-label={`${label}: ${value} visits`}>{value}</p><p className="text-xs brand-text-muted mt-1 mb-0">Visits</p></article>)}</section>}
      <div className="bg-white rounded shadow p-3" aria-busy={busy}>
        {failure ? <div role="alert" className="border border-red-200 bg-red-50 text-red-800 rounded p-4 flex flex-wrap items-start gap-3"><i className="fas fa-exclamation-triangle mt-1" aria-hidden="true"/><div className="flex-1 min-w-0"><p className="font-semibold">{failure.title}</p><p className="text-sm">{failure.advice}</p><p className="text-xs mt-1 break-words">Details: {error}</p></div><button type="button" className={recordsButtonClass} disabled={busy} onClick={()=>setRefresh(value=>value+1)}><i className="fas fa-redo" aria-hidden="true"/>Retry</button></div>
          : busy && !data.rows.length ? <p role="status" className="p-6 brand-text-muted">Loading records…</p>
          : recordsTable({ label:visitView==='unserved'?'Unserved Patients':categoryLabel, columns, rows:data.rows, action:visitView==='unserved'?undefined:rowAction,
              emptyMessage:visitView==='unserved'?'No patient visits match the selected date and filters.':filtered ? 'No records match the applied filters. Remove a filter or select Reset.' : 'No records are stored in this category yet.' })}
        {recordsPagination({ page:current.page, total:data.total||0, limit:data.limit||PAGE_SIZE, rowCount:data.rows.length, busy, failed:Boolean(failure),
          onPrevious:()=>goToPage(current.page-1), onNext:()=>goToPage(current.page+1), onRefresh:()=>setRefresh(value=>value+1) })}
      </div>
      {detail&&<section aria-label={detail.title} className="bg-white shadow rounded p-4"><div className="flex justify-between items-center gap-3 mb-3"><h2 className="font-bold m-0">{detail.title}</h2><button type="button" className={recordsButtonClass} onClick={()=>setDetail(null)}><i className="fas fa-times" aria-hidden="true"/>Close</button></div>{detail.busy?<p role="status">Loading…</p>:detail.error?<p role="alert">{detail.error}</p>:<>{recordsTable({ label:detail.title, columns:detail.patient?patientColumns:activityColumns, rows:detail.rows||[] })}{!detail.patient&&<p className="text-sm mt-2">Page {detail.page} · {detail.total} events. Activity recording begins with Phase B; expiry and administrative revocation are not explicit logouts.</p>}{!detail.patient&&<div className="flex gap-2 mt-2"><button type="button" className={recordsButtonClass} disabled={detail.page===1} onClick={()=>inspect({id:detail.account},detail.page-1)}><i className="fas fa-chevron-left" aria-hidden="true"/>Previous activity</button><button type="button" className={recordsButtonClass} disabled={detail.page*20>=detail.total} onClick={()=>inspect({id:detail.account},detail.page+1)}>Next activity<i className="fas fa-chevron-right" aria-hidden="true"/></button></div>}</>}</section>}
    </div>
  </SiteFrame>;
}

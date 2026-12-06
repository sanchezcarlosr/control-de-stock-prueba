import {useEffect,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {MapPin,Warehouse,Plus} from 'lucide-react';
import {inventory} from '../services/inventory';
import type {Deposit} from '../types/database';
import EmptyState from '../components/EmptyState';
import {useAuth} from '../context/AuthContext';
import {errMsg} from '../lib/errors';
import ExportButton from '../components/ExportButton';
import {exportToExcel} from '../lib/exportExcel';

export default function Deposits(){
  const {isAdmin} = useAuth();
  const navigate = useNavigate();
  const [rows,setRows] = useState<Deposit[]>([]);
  const [error,setError] = useState('');
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [form,setForm] = useState({nombre:'',provincia:'',direccion:''});

  async function load(){ try{ setRows(await inventory.deposits()); }catch(e){ setError(errMsg(e)); } }
  useEffect(()=>{load()},[]);

  async function save(e:React.FormEvent){
    e.preventDefault(); setBusy(true); setError('');
    try{
      await inventory.createDeposit({nombre:form.nombre.trim(),provincia:form.provincia.trim(),direccion:form.direccion.trim()||null});
      setOpen(false); setForm({nombre:'',provincia:'',direccion:''}); await load();
    }catch(err){ setError(errMsg(err,'No se pudo crear el depósito')); }
    finally{ setBusy(false); }
  }

  const exportDeposits = () => exportToExcel('depositos','Depósitos',
    [{header:'Depósito',key:'nombre',width:28},{header:'Provincia',key:'provincia'},{header:'Dirección',key:'direccion',width:34}],
    rows.map(x=>({nombre:x.nombre,provincia:x.provincia,direccion:x.direccion||''})));

  return <>
    <div className="page-heading">
      <div><span className="eyebrow">UBICACIONES</span><h1>Depósitos</h1><p>Sedes registradas en el sistema</p></div>
      <div className="head-actions"><ExportButton onExport={exportDeposits}/>{isAdmin&&<button className="primary" onClick={()=>setOpen(true)}><Plus size={18}/> Nuevo</button>}</div>
    </div>
    {error&&<div className="notice warning">{error}</div>}
    <div className="deposit-list">{rows.length===0?<EmptyState text="No hay depósitos cargados"/>:rows.map(d=>
      <article className="deposit-card clickable" key={d.id} role="button" tabIndex={0} onClick={()=>navigate(`/depositos/${d.id}`)} onKeyDown={e=>{if(e.key==='Enter')navigate(`/depositos/${d.id}`)}}>
        <div className="deposit-icon"><Warehouse/></div>
        <div><b>{d.nombre}</b><span><MapPin size={13}/>{d.provincia}</span><small>{d.direccion||'Sin dirección registrada'}</small></div>
        <span className="chevron">›</span>
      </article>)}</div>
    {open&&<div className="modal-backdrop"><form className="modal" onSubmit={save}>
      <div className="modal-head"><div><h2>Nuevo depósito</h2><p>Registrá una sede</p></div>
        <button type="button" className="close" onClick={()=>setOpen(false)}>×</button></div>
      <label>Nombre *<input required value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label>
      <label>Provincia *<input required value={form.provincia} onChange={e=>setForm({...form,provincia:e.target.value})}/></label>
      <label>Dirección<input value={form.direccion} onChange={e=>setForm({...form,direccion:e.target.value})}/></label>
      <div className="modal-actions">
        <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancelar</button>
        <button className="primary" disabled={busy}>{busy?'Guardando...':'Guardar'}</button>
      </div>
    </form></div>}
  </>;
}

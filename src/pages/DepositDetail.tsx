import {useEffect,useState} from 'react';
import {useNavigate,useParams} from 'react-router-dom';
import {ArrowLeft,Boxes,MapPin,Package,ScanLine,Search} from 'lucide-react';
import {inventory} from '../services/inventory';
import type {ConsumableRow,Deposit,EquipmentRow} from '../types/database';
import EmptyState from '../components/EmptyState';
import EquipmentCard from '../components/EquipmentCard';
import EquipmentStateModal from '../components/EquipmentStateModal';
import {errMsg} from '../lib/errors';
import ExportButton from '../components/ExportButton';
import BarcodeScanner from '../components/BarcodeScanner';
import {exportToExcel} from '../lib/exportExcel';
import {ESTADOS} from '../lib/estado';

export default function DepositDetail(){
  const depId = Number(useParams().id);
  const navigate = useNavigate();
  const [deposit,setDeposit] = useState<Deposit|null>(null);
  const [equipment,setEquipment] = useState<EquipmentRow[]>([]);
  const [cons,setCons] = useState<ConsumableRow[]>([]);
  const [tab,setTab] = useState<'equipos'|'consumibles'>('equipos');
  const [q,setQ] = useState('');
  const [selected,setSelected] = useState<EquipmentRow|null>(null);
  const [scanning,setScanning] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');

  async function load(){
    try{
      const [d,e,c] = await Promise.all([inventory.deposits(),inventory.equipment(),inventory.consumables()]);
      setDeposit(d.find(x=>x.id===depId)||null);
      setEquipment(e.filter(x=>x.id_deposito_actual===depId).sort((a,b)=>(a.productos?.nombre||'').localeCompare(b.productos?.nombre||'')||a.numero_serie.localeCompare(b.numero_serie)));
      setCons(c.filter(x=>x.id_deposito===depId && Number(x.cantidad_actual)>0));
      setError('');
    }catch(err){ setError(errMsg(err,'No se pudo cargar el depósito')); }
    finally{ setLoading(false); }
  }
  useEffect(()=>{load()},[depId]);

  const back = <button type="button" className="back-btn" onClick={()=>navigate('/depositos')}><ArrowLeft size={16}/> Depósitos</button>;
  if(loading) return <>{back}<div className="empty">Cargando depósito...</div></>;
  if(!deposit) return <>{back}{error&&<div className="notice warning">{error}</div>}<EmptyState text="No se encontró el depósito"/></>;

  const needle = q.toLowerCase();
  const eqList = equipment.filter(x=>[x.productos?.nombre,x.productos?.marca,x.productos?.modelo,x.numero_serie,x.direccion_mac].join(' ').toLowerCase().includes(needle));
  const coList = cons.filter(x=>[x.productos?.nombre,x.productos?.marca].join(' ').toLowerCase().includes(needle));
  const count = (s:string) => equipment.filter(x=>x.estado===s).length;
  const exportDeposit = () => tab==='equipos'
    ? exportToExcel(`${deposit.nombre}_equipos`,'Equipos',
        [{header:'Producto',key:'producto',width:28},{header:'Marca',key:'marca'},{header:'Modelo',key:'modelo'},{header:'N° de serie',key:'serie',width:24},{header:'MAC',key:'mac',width:20},{header:'Estado',key:'estado',width:12}],
        eqList.map(x=>({producto:x.productos?.nombre,marca:x.productos?.marca,modelo:x.productos?.modelo,serie:x.numero_serie,mac:x.direccion_mac,estado:ESTADOS[x.estado].label})))
    : exportToExcel(`${deposit.nombre}_consumibles`,'Consumibles',
        [{header:'Producto',key:'producto',width:28},{header:'Marca',key:'marca'},{header:'Cantidad',key:'cantidad',width:12},{header:'Unidad',key:'unidad',width:12}],
        coList.map(x=>({producto:x.productos?.nombre,marca:x.productos?.marca,cantidad:Number(x.cantidad_actual),unidad:x.productos?.unidad_medida})));

  return <>
    {back}
    <div className="page-heading">
      <div><span className="eyebrow">DEPÓSITO</span><h1>{deposit.nombre}</h1>
        <p style={{display:'flex',alignItems:'center',gap:4}}><MapPin size={12}/>{deposit.provincia}{deposit.direccion?` · ${deposit.direccion}`:''}</p></div>
      <ExportButton onExport={exportDeposit}/>
    </div>
    {error&&<div className="notice warning">{error}</div>}
    <div className="badge-row">
      <span className="badge ok">{count('disponible')} libres</span>
      <span className="badge warn">{count('instalado')} instalados</span>
      <span className="badge bad">{count('fallado')} quemados</span>
      {count('en_transito')>0&&<span className="badge transit">{count('en_transito')} en viaje</span>}
    </div>
    <div className="segmented">
      <button className={tab==='equipos'?'selected':''} onClick={()=>setTab('equipos')}><Boxes size={16}/> Equipos ({equipment.length})</button>
      <button className={tab==='consumibles'?'selected':''} onClick={()=>setTab('consumibles')}><Package size={16}/> Consumibles ({cons.length})</button>
    </div>
    <div className="searchbox"><Search size={18}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar en este depósito..."/><button type="button" className="icon-scan" aria-label="Escanear" onClick={()=>setScanning(true)}><ScanLine size={18}/></button></div>
    {scanning&&<BarcodeScanner onClose={()=>setScanning(false)} onDetected={c=>{setQ(c);setScanning(false);}}/>}
    <div className="stock-list">
      {tab==='equipos'
        ? (eqList.length===0?<EmptyState text="No hay equipos en este depósito"/>:eqList.map(x=><EquipmentCard key={x.id} eq={x} onClick={()=>setSelected(x)}/>))
        : (coList.length===0?<EmptyState text="No hay consumibles en este depósito"/>:coList.map(x=>
          <article className="stock-card" key={x.id}>
            <div><b>{x.productos?.nombre||'Producto'}</b><small>Unidad: {x.productos?.unidad_medida||'unidad'}</small></div>
            <strong>{Number(x.cantidad_actual).toLocaleString('es-AR')}</strong>
          </article>))}
    </div>
    {selected&&<EquipmentStateModal eq={selected} onClose={()=>setSelected(null)} onChanged={load}/>}
  </>;
}

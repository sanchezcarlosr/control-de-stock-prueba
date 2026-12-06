import {useEffect,useState} from 'react';
import {Search,Boxes,Package,ScanLine} from 'lucide-react';
import {inventory} from '../services/inventory';
import type {ConsumableRow,EquipmentRow,EquipmentState} from '../types/database';
import EmptyState from '../components/EmptyState';
import EquipmentCard from '../components/EquipmentCard';
import EquipmentStateModal from '../components/EquipmentStateModal';
import ExportButton from '../components/ExportButton';
import BarcodeScanner from '../components/BarcodeScanner';
import {ESTADOS} from '../lib/estado';
import {errMsg} from '../lib/errors';
import {exportToExcel} from '../lib/exportExcel';

export default function Stock(){
  const [serial,setSerial] = useState<EquipmentRow[]>([]);
  const [cons,setCons] = useState<ConsumableRow[]>([]);
  const [q,setQ] = useState('');
  const [tab,setTab] = useState<'equipos'|'consumibles'>('equipos');
  const [estado,setEstado] = useState<'todos'|EquipmentState>('todos');
  const [selected,setSelected] = useState<EquipmentRow|null>(null);
  const [scanning,setScanning] = useState(false);
  const [error,setError] = useState('');

  async function load(){
    try{
      const [a,b] = await Promise.all([inventory.equipment(),inventory.consumables()]);
      setSerial(a); setCons(b); setError('');
    }catch(e){ setError(errMsg(e)); }
  }
  useEffect(()=>{load()},[]);

  const needle = q.toLowerCase();
  const eqFiltered = serial.filter(x=>(estado==='todos'||x.estado===estado) &&
    [x.productos?.nombre,x.productos?.marca,x.productos?.modelo,x.numero_serie,x.direccion_mac,x.depositos?.nombre,ESTADOS[x.estado].label].join(' ').toLowerCase().includes(needle));
  const coFiltered = cons.filter(x=>[x.productos?.nombre,x.productos?.marca,x.depositos?.nombre].join(' ').toLowerCase().includes(needle));

  const exportStock = () => tab==='equipos'
    ? exportToExcel('stock_equipos','Equipos',
        [{header:'Producto',key:'producto',width:28},{header:'Marca',key:'marca'},{header:'Modelo',key:'modelo'},{header:'N° de serie',key:'serie',width:24},{header:'MAC',key:'mac',width:20},{header:'Depósito',key:'deposito',width:22},{header:'Estado',key:'estado',width:12}],
        eqFiltered.map(x=>({producto:x.productos?.nombre,marca:x.productos?.marca,modelo:x.productos?.modelo,serie:x.numero_serie,mac:x.direccion_mac,deposito:x.depositos?.nombre,estado:ESTADOS[x.estado].label})))
    : exportToExcel('stock_consumibles','Consumibles',
        [{header:'Producto',key:'producto',width:28},{header:'Marca',key:'marca'},{header:'Depósito',key:'deposito',width:22},{header:'Cantidad',key:'cantidad',width:12},{header:'Unidad',key:'unidad',width:12}],
        coFiltered.map(x=>({producto:x.productos?.nombre,marca:x.productos?.marca,deposito:x.depositos?.nombre,cantidad:Number(x.cantidad_actual),unidad:x.productos?.unidad_medida})));

  return <>
    <div className="page-heading">
      <div><span className="eyebrow">EXISTENCIAS</span><h1>Stock</h1><p>Consulta por depósito y artículo</p></div>
      <ExportButton onExport={exportStock}/>
    </div>
    {error&&<div className="notice warning">{error}</div>}
    <div className="segmented">
      <button className={tab==='equipos'?'selected':''} onClick={()=>setTab('equipos')}><Boxes size={16}/> Equipos</button>
      <button className={tab==='consumibles'?'selected':''} onClick={()=>setTab('consumibles')}><Package size={16}/> Consumibles</button>
    </div>
    <div className="searchbox"><Search size={18}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar producto, serie o depósito..."/>
      <button type="button" className="icon-scan" aria-label="Escanear" onClick={()=>setScanning(true)}><ScanLine size={18}/></button></div>
    {scanning&&<BarcodeScanner onClose={()=>setScanning(false)} onDetected={c=>{setQ(c);setScanning(false);}}/>}
    {tab==='equipos'&&<select className="filter-select" value={estado} onChange={e=>setEstado(e.target.value as 'todos'|EquipmentState)}>
      <option value="todos">Todos los estados</option>
      <option value="disponible">Libres</option><option value="instalado">Instalados</option>
      <option value="fallado">Quemados</option><option value="en_transito">En viaje</option>
    </select>}
    <div className="stock-list">
      {tab==='equipos'
        ? (eqFiltered.length===0?<EmptyState text="No hay equipos para mostrar"/>:eqFiltered.map(x=><EquipmentCard key={x.id} eq={x} showDeposit onClick={()=>setSelected(x)}/>))
        : (coFiltered.length===0?<EmptyState text="No hay consumibles para mostrar"/>:coFiltered.map(x=>
          <article className="stock-card" key={x.id}>
            <div><b>{x.productos?.nombre||'Producto'}</b><small>{x.depositos?.nombre||'Depósito sin nombre'}</small><small>Unidad: {x.productos?.unidad_medida||'unidad'}</small></div>
            <strong>{Number(x.cantidad_actual).toLocaleString('es-AR')}</strong>
          </article>))}
    </div>
    {selected&&<EquipmentStateModal eq={selected} onClose={()=>setSelected(null)} onChanged={load}/>}
  </>;
}

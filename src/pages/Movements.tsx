import {useEffect,useRef,useState} from 'react';
import {ArrowDownToLine,ArrowUpFromLine,ArrowLeftRight,Plus,ScanLine,Trash2} from 'lucide-react';
import {inventory} from '../services/inventory';
import type {MovementItem} from '../services/inventory';
import type {Consumable,Deposit,Equipment,Movement,MovementType,Product} from '../types/database';
import EmptyState from '../components/EmptyState';
import ExportButton from '../components/ExportButton';
import ScanField from '../components/ScanField';
import BarcodeScanner from '../components/BarcodeScanner';
import {errMsg} from '../lib/errors';
import {normalizeMac} from '../lib/barcode';
import {exportToExcel,fmtDate} from '../lib/exportExcel';

type Unit = {serie:string; mac:string};
type Line = {key:number; product:string; quantity:string; units:Unit[]; equipmentIds:number[]};
const newUnit = ():Unit => ({serie:'',mac:''});
const newLine = (key:number):Line => ({key,product:'',quantity:'1',units:[newUnit()],equipmentIds:[]});

function summarize(m:Movement){
  const items = (m.detalle_movimientos||[]).map(d=>{
    const name = d.productos?.nombre||'Producto';
    return d.equipos_serializados ? `${name} (${d.equipos_serializados.numero_serie})` : `${name} ×${Number(d.cantidad).toLocaleString('es-AR')}`;
  });
  return items.length ? items.join(', ') : (m.observaciones||`Movimiento #${m.id}`);
}
function route(m:Movement){
  if(m.tipo_movimiento==='ingreso') return `→ ${m.destino?.nombre||'—'}`;
  if(m.tipo_movimiento==='egreso') return `${m.origen?.nombre||'—'} →`;
  return `${m.origen?.nombre||'—'} → ${m.destino?.nombre||'—'}`;
}
const ESTADO_MOV = {completado:'Completado',en_viaje:'En viaje',recibido:'Llegó'} as const;
const TIPO_MOV = {ingreso:'Ingreso',egreso:'Egreso',traslado:'Traslado'} as const;

export default function Movements(){
  const [rows,setRows] = useState<Movement[]>([]);
  const [deposits,setDeposits] = useState<Deposit[]>([]);
  const [products,setProducts] = useState<Product[]>([]);
  const [equipment,setEquipment] = useState<Equipment[]>([]);
  const [consumables,setConsumables] = useState<Consumable[]>([]);
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [formError,setFormError] = useState('');
  const [success,setSuccess] = useState('');
  const [arriving,setArriving] = useState<number|null>(null);
  const [tipo,setTipo] = useState<MovementType>('ingreso');
  const [from,setFrom] = useState('');
  const [to,setTo] = useState('');
  const [notes,setNotes] = useState('');
  const [lines,setLines] = useState<Line[]>([newLine(1)]);
  const [scanner,setScanner] = useState<((code:string)=>void)|null>(null);
  const keyRef = useRef(1);

  async function load(){
    try{
      const [m,d,p,e,c] = await Promise.all([inventory.movements(),inventory.deposits(),inventory.products(),inventory.equipment(),inventory.consumables()]);
      setRows(m);setDeposits(d);setProducts(p);setEquipment(e);setConsumables(c);setError('');
    }catch(err){ setError(errMsg(err,'No se pudieron cargar los movimientos')); }
  }
  useEffect(()=>{load()},[]);

  async function markArrived(id:number){
    if(!window.confirm('¿Confirmás que la mercadería llegó al depósito destino?')) return;
    setArriving(id); setError(''); setSuccess('');
    try{ await inventory.confirmarLlegada(id); setSuccess('Llegada confirmada: el stock ya figura en el depósito destino.'); await load(); }
    catch(err){ setError(errMsg(err,'No se pudo confirmar la llegada')); }
    finally{ setArriving(null); }
  }

  async function exportMovements(){
    const all = await inventory.movements(null);
    const data:Record<string,string|number|null|undefined>[] = [];
    for(const m of all){
      const base = {fecha:fmtDate(m.fecha_hora),tipo:TIPO_MOV[m.tipo_movimiento],estado:ESTADO_MOV[m.estado]||'',origen:m.origen?.nombre||'',destino:m.destino?.nombre||'',llegada:fmtDate(m.fecha_llegada),obs:m.observaciones||''};
      const det = m.detalle_movimientos||[];
      if(det.length===0) data.push({...base,producto:'',serie:'',cantidad:''});
      else det.forEach(d=>data.push({...base,producto:d.productos?.nombre||'',serie:d.equipos_serializados?.numero_serie||'',cantidad:Number(d.cantidad)}));
    }
    await exportToExcel('movimientos','Movimientos',[
      {header:'Fecha',key:'fecha',width:17},{header:'Tipo',key:'tipo',width:11},{header:'Estado',key:'estado',width:12},
      {header:'Origen',key:'origen',width:22},{header:'Destino',key:'destino',width:22},{header:'Producto',key:'producto',width:28},
      {header:'N° de serie',key:'serie',width:24},{header:'Cantidad',key:'cantidad',width:10},{header:'Llegada',key:'llegada',width:17},{header:'Observaciones',key:'obs',width:34},
    ],data);
  }

  function openModal(t:MovementType){
    setTipo(t);setFrom('');setTo('');setNotes('');setFormError('');setSuccess('');
    keyRef.current+=1; setLines([newLine(keyRef.current)]); setOpen(true);
  }
  function changeTipo(t:MovementType){ setTipo(t); setFrom(''); setTo(''); setLines(ls=>ls.map(l=>({...l,equipmentIds:[]}))); }
  function changeFrom(v:string){ setFrom(v); setLines(ls=>ls.map(l=>({...l,equipmentIds:[]}))); }
  function patchLine(key:number,patch:Partial<Line>){ setLines(ls=>ls.map(l=>l.key===key?{...l,...patch}:l)); }
  function addLine(){ keyRef.current+=1; setLines(ls=>[...ls,newLine(keyRef.current)]); }
  function removeLine(key:number){ setLines(ls=>ls.length>1?ls.filter(l=>l.key!==key):ls); }
  function patchUnit(key:number,idx:number,patch:Partial<Unit>){ setLines(ls=>ls.map(l=>l.key===key?{...l,units:l.units.map((u,i)=>i===idx?{...u,...patch}:u)}:l)); }
  function addUnit(key:number){ setLines(ls=>ls.map(l=>l.key===key?{...l,units:[...l.units,newUnit()]}:l)); }
  function removeUnit(key:number,idx:number){ setLines(ls=>ls.map(l=>l.key===key&&l.units.length>1?{...l,units:l.units.filter((_,i)=>i!==idx)}:l)); }

  const available = (productId:number) => equipment.filter(e=>e.id_producto===productId && e.id_deposito_actual===Number(from) && e.estado==='disponible');
  const consumableStock = (productId:number) => Number(consumables.find(c=>c.id_producto===productId && c.id_deposito===Number(from))?.cantidad_actual||0);

  // Egreso/traslado: marca el equipo cuyo número de serie o MAC coincide con el código escaneado
  function selectByScan(key:number,productId:number,code:string){
    const c = code.trim().toLowerCase();
    const mac = normalizeMac(code).toLowerCase();
    const eq = available(productId).find(e=>e.numero_serie.toLowerCase()===c || (e.direccion_mac||'').toLowerCase()===c || (e.direccion_mac||'').toLowerCase()===mac);
    if(!eq){ setFormError(`El código "${code}" no corresponde a un equipo libre de este producto en el depósito de origen.`); return; }
    setFormError('');
    setLines(ls=>ls.map(l=>l.key===key&&!l.equipmentIds.includes(eq.id)?{...l,equipmentIds:[...l.equipmentIds,eq.id]}:l));
  }

  function buildItems():MovementItem[]{
    const items:MovementItem[] = [];
    const seen = new Set<string>();
    for(const l of lines){
      const p = products.find(x=>x.id===Number(l.product));
      if(!p) throw new Error('Seleccioná un producto en cada artículo');
      if(p.es_serializado){
        if(tipo==='ingreso'){
          const filled = l.units.filter(u=>u.serie.trim()||u.mac.trim());
          if(filled.length===0) throw new Error(`Ingresá al menos un equipo de "${p.nombre}"`);
          for(const u of filled){
            const serie = u.serie.trim();
            if(!serie) throw new Error(`Falta el número de serie de un equipo de "${p.nombre}"`);
            if(seen.has(serie.toLowerCase())) throw new Error(`El número de serie "${serie}" está repetido`);
            seen.add(serie.toLowerCase());
            items.push({id_producto:p.id,cantidad:1,numero_serie:serie,direccion_mac:u.mac.trim()||null});
          }
        }else{
          if(l.equipmentIds.length===0) throw new Error(`Seleccioná al menos un equipo de "${p.nombre}"`);
          l.equipmentIds.forEach(id=>items.push({id_producto:p.id,cantidad:1,id_equipo:id}));
        }
      }else{
        const q = Number(l.quantity);
        if(!(q>0)) throw new Error(`La cantidad de "${p.nombre}" debe ser mayor a 0`);
        if(tipo!=='ingreso' && q>consumableStock(p.id)) throw new Error(`Stock insuficiente de "${p.nombre}" en el depósito de origen`);
        items.push({id_producto:p.id,cantidad:q});
      }
    }
    return items;
  }

  async function submit(e:React.FormEvent){
    e.preventDefault(); setFormError('');
    if(tipo!=='ingreso' && !from) return setFormError('Seleccioná el depósito de origen');
    if(tipo!=='egreso' && !to) return setFormError('Seleccioná el depósito de destino');
    if(tipo==='traslado' && from===to) return setFormError('El origen y el destino deben ser distintos');
    setBusy(true);
    try{
      const items = buildItems();
      await inventory.registrarMovimiento({
        tipo, origen:tipo==='ingreso'?null:Number(from), destino:tipo==='egreso'?null:Number(to),
        observaciones:notes.trim(), items,
      });
      setOpen(false);
      setSuccess(tipo==='traslado'?'Traslado registrado: quedó En viaje hasta que marques la llegada.':`Movimiento registrado (${items.length} ${items.length===1?'registro':'registros'}).`);
      await load();
    }catch(err){ setFormError(errMsg(err,'No se pudo registrar el movimiento')); }
    finally{ setBusy(false); }
  }

  return <>
    <div className="page-heading">
      <div><span className="eyebrow">OPERACIONES</span><h1>Movimientos</h1><p>Entradas, salidas y traslados</p></div>
      <div className="head-actions">
        <ExportButton onExport={exportMovements}/>
        <button className="primary" onClick={()=>openModal('ingreso')}><Plus size={18}/> Registrar</button>
      </div>
    </div>
    {error&&<div className="notice warning">{error}</div>}
    {success&&<div className="notice success">{success}</div>}
    <div className="quick-actions">
      <button onClick={()=>openModal('ingreso')}><ArrowDownToLine/>Ingreso</button>
      <button onClick={()=>openModal('egreso')}><ArrowUpFromLine/>Egreso</button>
      <button onClick={()=>openModal('traslado')}><ArrowLeftRight/>Traslado</button>
    </div>
    <section className="panel">
      <div className="section-head"><div><h2>Historial</h2><p>Últimos 50 movimientos (el Excel incluye todos)</p></div></div>
      {rows.length===0?<EmptyState text="Todavía no hay movimientos"/>:
        <div className="movement-list">{rows.map(m=>
          <div className="movement-row" key={m.id}>
            <span className={'movement-dot '+m.tipo_movimiento}></span>
            <div><b>{m.tipo_movimiento}</b><small>{summarize(m)}</small><small className="sub">{route(m)}{m.observaciones?` · ${m.observaciones}`:''}</small>
              {m.estado==='en_viaje'&&<span className="mov-status"><span className="badge transit">En viaje</span>
                <button type="button" className="link-btn" disabled={arriving===m.id} onClick={()=>markArrived(m.id)}>{arriving===m.id?'Confirmando...':'Marcar llegada'}</button></span>}
              {m.estado==='recibido'&&<span className="mov-status"><span className="badge ok">Llegó{m.fecha_llegada?` · ${new Date(m.fecha_llegada).toLocaleDateString('es-AR')}`:''}</span></span>}
            </div>
            <time>{new Date(m.fecha_hora).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'})}</time>
          </div>)}</div>}
    </section>

    {open&&<div className="modal-backdrop"><form className="modal" onSubmit={submit}>
      <div className="modal-head">
        <div><h2>Registrar movimiento</h2><p>El stock se actualiza de forma atómica</p></div>
        <button type="button" className="close" onClick={()=>setOpen(false)}>×</button>
      </div>
      <label>Tipo
        <select value={tipo} onChange={e=>changeTipo(e.target.value as MovementType)}>
          <option value="ingreso">Ingreso</option><option value="egreso">Egreso</option><option value="traslado">Traslado</option>
        </select>
      </label>
      <div className="form-grid">
        {tipo!=='ingreso'&&<label>Depósito origen
          <select value={from} onChange={e=>changeFrom(e.target.value)}>
            <option value="">Seleccionar</option>{deposits.map(d=><option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select></label>}
        {tipo!=='egreso'&&<label>Depósito destino
          <select value={to} onChange={e=>setTo(e.target.value)}>
            <option value="">Seleccionar</option>{deposits.map(d=><option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select></label>}
      </div>

      {lines.map((l,idx)=>{
        const p = products.find(x=>x.id===Number(l.product));
        const avail = p&&p.es_serializado&&tipo!=='ingreso' ? available(p.id) : [];
        return <div className="line-box" key={l.key}>
          <div className="line-head"><span>Artículo {idx+1}</span>
            {lines.length>1&&<button type="button" onClick={()=>removeLine(l.key)}><Trash2 size={14}/> Quitar</button>}</div>
          <select value={l.product} onChange={e=>patchLine(l.key,{product:e.target.value,equipmentIds:[],units:[newUnit()]})}>
            <option value="">Seleccionar producto</option>
            {products.map(x=><option key={x.id} value={x.id}>{x.nombre}{x.marca?` · ${x.marca}`:''}{x.modelo?` ${x.modelo}`:''}</option>)}
          </select>
          {p&&(p.es_serializado
            ? (tipo==='ingreso'
              ? <div className="units">
                  {l.units.map((u,ui)=><div className="unit-row" key={ui}>
                    <label>Número de serie *<ScanField value={u.serie} onChange={v=>patchUnit(l.key,ui,{serie:v})} placeholder="Escaneá o escribí la serie"/></label>
                    <label>Dirección MAC<ScanField format={normalizeMac} value={u.mac} onChange={v=>patchUnit(l.key,ui,{mac:v})} placeholder="Opcional"/></label>
                    {l.units.length>1&&<button type="button" className="link-btn danger-link" onClick={()=>removeUnit(l.key,ui)}>Quitar equipo</button>}
                  </div>)}
                  <button type="button" className="secondary" onClick={()=>addUnit(l.key)}><Plus size={16}/> Agregar otro equipo</button>
                </div>
              : !from ? <span className="hint">Elegí primero el depósito de origen.</span>
              : avail.length===0 ? <span className="hint">No hay equipos libres de este producto en el origen.</span>
              : <>
                  <button type="button" className="secondary" onClick={()=>setScanner(()=>(code:string)=>selectByScan(l.key,p.id,code))}><ScanLine size={16}/> Escanear equipo (serie o MAC)</button>
                  <div className="check-list">{avail.map(eq=>
                    <label className="check-item" key={eq.id}>
                      <input type="checkbox" checked={l.equipmentIds.includes(eq.id)}
                        onChange={ev=>patchLine(l.key,{equipmentIds:ev.target.checked?[...l.equipmentIds,eq.id]:l.equipmentIds.filter(i=>i!==eq.id)})}/>
                      {eq.numero_serie}{eq.direccion_mac?` · ${eq.direccion_mac}`:''}
                    </label>)}</div>
                </>)
            : <label>Cantidad ({p.unidad_medida})
                <input type="number" min="0.01" step="0.01" value={l.quantity} onChange={e=>patchLine(l.key,{quantity:e.target.value})}/>
                {tipo!=='ingreso'&&from&&<span className="hint">Disponible en origen: {consumableStock(p.id).toLocaleString('es-AR')}</span>}
              </label>)}
        </div>;
      })}
      <button type="button" className="secondary" onClick={addLine}><Plus size={16}/> Agregar otro artículo</button>

      <label>Observaciones<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Remito, motivo, cliente..."/></label>
      {tipo==='traslado'&&<div className="notice info">El traslado quedará <b>En viaje</b> hasta que marques la llegada en el historial.</div>}
      {formError&&<div className="notice warning">{formError}</div>}
      <div className="modal-actions">
        <button type="button" className="secondary" onClick={()=>setOpen(false)}>Cancelar</button>
        <button className="primary" disabled={busy}>{busy?'Registrando...':'Confirmar movimiento'}</button>
      </div>
    </form></div>}
    {scanner&&<BarcodeScanner onClose={()=>setScanner(null)} onDetected={code=>{scanner(code); setScanner(null);}}/>}
  </>;
}

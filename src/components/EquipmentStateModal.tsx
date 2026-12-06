import {useState} from 'react';
import {inventory} from '../services/inventory';
import type {EquipmentRow,EquipmentState} from '../types/database';
import {ESTADOS} from '../lib/estado';
import {errMsg} from '../lib/errors';

const OPTIONS:{estado:'disponible'|'instalado'|'fallado'; label:string; cls:string}[] = [
  {estado:'disponible', label:'Libre', cls:'ok'},
  {estado:'instalado', label:'Instalado', cls:'warn'},
  {estado:'fallado', label:'Quemado', cls:'bad'},
];

export default function EquipmentStateModal({eq,onClose,onChanged}:{eq:EquipmentRow; onClose:()=>void; onChanged:()=>void|Promise<void>}){
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const inTransit = eq.estado==='en_transito';

  async function change(estado:Exclude<EquipmentState,'en_transito'>){
    setBusy(true); setError('');
    try{ await inventory.cambiarEstadoEquipo(eq.id,estado); await onChanged(); onClose(); }
    catch(e){ setError(errMsg(e,'No se pudo cambiar el estado')); setBusy(false); }
  }

  return <div className="modal-backdrop"><div className="modal">
    <div className="modal-head">
      <div><h2>{eq.productos?.nombre||'Equipo'}</h2>
        <p>Serie: {eq.numero_serie}{eq.direccion_mac?` · ${eq.direccion_mac}`:''}</p></div>
      <button type="button" className="close" onClick={onClose}>×</button>
    </div>
    <div>Estado actual: <span className={`badge ${ESTADOS[eq.estado].cls}`}>{ESTADOS[eq.estado].label}</span></div>
    {inTransit
      ? <div className="notice info">El equipo está en viaje. Confirmá la llegada del traslado en Movimientos para poder cambiar su estado.</div>
      : <div className="state-actions">{OPTIONS.map(o=>
          <button key={o.estado} type="button" className={`state-btn ${o.cls} ${eq.estado===o.estado?'current':''}`} disabled={busy||eq.estado===o.estado} onClick={()=>change(o.estado)}>{o.label}</button>)}</div>}
    {error&&<div className="notice warning">{error}</div>}
    <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cerrar</button></div>
  </div></div>;
}

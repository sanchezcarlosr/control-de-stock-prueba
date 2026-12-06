import {useState} from 'react';
import {FileSpreadsheet} from 'lucide-react';
import {errMsg} from '../lib/errors';

export default function ExportButton({onExport,disabled}:{onExport:()=>Promise<void>|void; disabled?:boolean}){
  const [busy,setBusy] = useState(false);
  async function click(){
    setBusy(true);
    try{ await onExport(); }
    catch(e){ window.alert(errMsg(e,'No se pudo exportar el archivo')); }
    finally{ setBusy(false); }
  }
  return <button type="button" className="secondary export-btn" title="Exportar a Excel" aria-label="Exportar a Excel" disabled={busy||disabled} onClick={click}>
    <FileSpreadsheet size={17}/><span className="export-label">{busy?'Generando...':'Excel'}</span>
  </button>;
}

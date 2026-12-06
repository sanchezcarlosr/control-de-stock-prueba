import {useState} from 'react';
import {ScanLine} from 'lucide-react';
import BarcodeScanner from './BarcodeScanner';

type Props = {value:string; onChange:(v:string)=>void; placeholder?:string; required?:boolean; format?:(raw:string)=>string};

// Input de texto + botón para completar el valor escaneando un código con la cámara.
export default function ScanField({value,onChange,placeholder,required,format}:Props){
  const [open,setOpen] = useState(false);
  return <>
    <div className="inline-row">
      <input required={required} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/>
      <button type="button" className="scan-btn" aria-label="Escanear código" onClick={()=>setOpen(true)}><ScanLine size={18}/></button>
    </div>
    {open&&<BarcodeScanner onClose={()=>setOpen(false)} onDetected={code=>{onChange(format?format(code):code); setOpen(false);}}/>}
  </>;
}

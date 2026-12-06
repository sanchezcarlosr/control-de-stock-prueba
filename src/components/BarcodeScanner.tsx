import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {BrowserMultiFormatReader} from '@zxing/browser';
import {BarcodeFormat,DecodeHintType} from '@zxing/library';
import {X} from 'lucide-react';

// Se omiten formatos sin checksum fuerte (ITF, Codabar, Code 93): generan lecturas falsas con ruido de cámara.
const FORMATS = [
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX,
];

type Props = {onDetected:(text:string)=>void; onClose:()=>void; title?:string};

export default function BarcodeScanner({onDetected,onClose,title='Escaneá el código de barras'}:Props){
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);
  const lastRef = useRef({text:'',n:0});
  const detectedRef = useRef(onDetected);
  detectedRef.current = onDetected;
  const [error,setError] = useState('');
  const [ready,setReady] = useState(false);

  useEffect(()=>{
    if(!window.isSecureContext || !navigator.mediaDevices?.getUserMedia){
      setError(`La cámara solo funciona en https o en localhost. Estás en: ${window.location.origin}`);
      return;
    }
    let cancelled = false;
    let controls:{stop:()=>void}|null = null;

    // El arranque se difiere un tick: en modo desarrollo React monta/desmonta/monta el efecto y,
    // sin esto, el primer intento frenaba la cámara del segundo (mismo <video>).
    const timer = setTimeout(()=>{
      const hints = new Map<DecodeHintType,unknown>();
      hints.set(DecodeHintType.POSSIBLE_FORMATS,FORMATS);
      hints.set(DecodeHintType.TRY_HARDER,true);
      const reader = new BrowserMultiFormatReader(hints,{delayBetweenScanAttempts:120});

      reader.decodeFromConstraints(
        {video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}},
        videoRef.current!,
        (result)=>{
          if(!result || doneRef.current) return;
          const text = result.getText().trim();
          if(text.length<3) return;
          // Exige la misma lectura dos veces seguidas para descartar falsos positivos
          lastRef.current = lastRef.current.text===text ? {text,n:lastRef.current.n+1} : {text,n:1};
          if(lastRef.current.n>=2){
            doneRef.current = true;
            navigator.vibrate?.(80);
            detectedRef.current(text);
          }
        },
      ).then(c=>{ if(cancelled) c.stop(); else controls=c; })
       .catch((e:{name?:string;message?:string})=>{
         console.error('Error de cámara/escáner:',e);
         if(cancelled) return;
         if(e?.name==='NotAllowedError') setError('Permiso de cámara denegado. Habilitalo desde el ícono de candado de la barra de direcciones y volvé a intentar.');
         else if(e?.name==='NotFoundError') setError('No se encontró una cámara en este dispositivo.');
         else if(e?.name==='NotReadableError') setError('La cámara está siendo usada por otra aplicación (Zoom, Teams, otra pestaña...). Cerrala e intentá de nuevo.');
         else setError(`${e?.name||'Error'}: ${e?.message||'No se pudo iniciar la cámara.'}`);
       });
    },0);

    return ()=>{ cancelled = true; clearTimeout(timer); controls?.stop(); };
  },[]);

  return createPortal(
    <div className="scanner-backdrop">
      <div className="scanner-head"><b>{title}</b>
        <button type="button" className="close" onClick={onClose} aria-label="Cerrar"><X size={18}/></button></div>
      <div className="scanner-box">
        <video ref={videoRef} muted playsInline onPlaying={()=>setReady(true)}/>
        <div className="scanner-line"/>
      </div>
      {error
        ? <div className="notice warning">{error}</div>
        : <p className="scanner-hint">{ready?'Apuntá la cámara al código y mantené el celular firme. Si no lo lee, acercalo o mejorá la luz.':'Iniciando cámara... aceptá el permiso si el navegador lo pide.'}</p>}
      <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
    </div>,
    document.body,
  );
}

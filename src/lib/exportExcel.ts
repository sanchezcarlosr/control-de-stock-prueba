export type ExcelColumn = {header:string; key:string; width?:number};
export type ExcelRow = Record<string,string|number|null|undefined>;

// exceljs se carga recién al exportar, para no engordar la carga inicial de la app.
export async function exportToExcel(baseName:string, sheetName:string, columns:ExcelColumn[], rows:ExcelRow[]){
  const mod:any = await import('exceljs');
  const ExcelJS = mod.default ?? mod;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Control de stock'; wb.created = new Date();
  const ws = wb.addWorksheet(sheetName.slice(0,31));
  ws.columns = columns.map(c=>({header:c.header,key:c.key,width:c.width??18}));
  ws.addRows(rows);
  const head = ws.getRow(1);
  head.font = {bold:true,color:{argb:'FFFFFFFF'}};
  head.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF1F3A5F'}};
  ws.views = [{state:'frozen',ySplit:1}];
  ws.autoFilter = {from:{row:1,column:1},to:{row:1,column:columns.length}};

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `${baseName}_${new Date().toISOString().slice(0,10)}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

export const fmtDate = (iso?:string|null) => iso ? new Date(iso).toLocaleString('es-AR',{dateStyle:'short',timeStyle:'short'}) : '';

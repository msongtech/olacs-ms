/* =====================================================================================
   EXPORT / PRINT UTILITIES (shared across Class Summary, Rankings, Attendance, Reports)
===================================================================================== */
const Export = (function(){
  function toExcel(headers, rows, filename, sheetName){
    if(typeof XLSX === 'undefined'){ alert('Excel export library did not load — check your connection and try again.'); return; }
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName || 'Sheet1');
    XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : filename + '.xlsx');
  }
  function toCSV(headers, rows, filename){
    const esc = value => '"' + String(value === undefined || value === null ? '' : value).replace(/"/g,'""') + '"';
    const csv = [headers, ...rows].map(row=>row.map(esc).join(',')).join('\r\n');
    const blob = new Blob(['\ufeff' + csv], {type:'text/csv;charset=utf-8;'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename.endsWith('.csv') ? filename : filename + '.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  function toPDF(title, headers, rows, filename){
    if(typeof window.jspdf === 'undefined'){ alert('PDF export library did not load — check your connection and try again.'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: headers.length > 7 ? 'landscape' : 'portrait', unit:'mm', format:'a4' });
    doc.setFontSize(13);
    doc.text(title, 14, 15);
    doc.setFontSize(9);
    doc.text(`${SETTINGS.schoolName} \u2014 ${currentTermName()}`, 14, 21);
    doc.autoTable({ head:[headers], body: rows, startY: 26, styles:{fontSize:8}, headStyles:{fillColor:[110,31,43]} });
    doc.save(filename.endsWith('.pdf') ? filename : filename + '.pdf');
  }
  function printSection(innerHtml, title, orientation, margin){
    // Auto-detect orientation from column count if not given: wide tables (many <th>) print landscape.
    if(!orientation){
      const thCount = (innerHtml.match(/<th/g)||[]).length;
      orientation = thCount > 6 ? 'landscape' : 'portrait';
    }
    const w = window.open('', '_blank');
    w.document.write(`<html><head><title>${title}</title>
      <style>
        @page{ size:A4 ${orientation}; margin:${margin||'8mm'}; }
        *{box-sizing:border-box;}
        html,body{ margin:0; padding:0; }
        body{ font-family:'Inter',Arial,sans-serif; color:#000; width:100%; }
        table{ width:100%; border-collapse:collapse; font-size:10.5px; table-layout:auto; }
        th,td{ border:1px solid #4A4A4A; padding:4px 6px; text-align:center; color:#000; word-break:break-word; }
        th{ background:#6E1F2B; color:#fff; text-transform:uppercase; font-size:9px; }
        td.left, th.left{ text-align:left; }
        h1{ font-size:15px; margin:0 0 3px; color:#000; } .meta{ font-size:10.5px; color:#333; margin-bottom:10px; }
        @media print{ body{ -webkit-print-color-adjust:exact; print-color-adjust:exact; } }
      </style></head><body>${innerHtml}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(()=> w.print(), 300);
  }
  return { toExcel, toCSV, toPDF, printSection };
})();

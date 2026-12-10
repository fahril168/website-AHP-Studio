/* Import & Journal Export Module for AHP Studio (Excel, CSV, SVG/PNG, Markdown/LaTeX, JSON) */
(function (root) {
  'use strict';

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 150);
  }

  function parseCSVText(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field.trim());
          field = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(field.trim());
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field.trim());
      rows.push(row);
    }
    return rows;
  }

  function parseUploadedFile(file) {
    return new Promise(function (resolve, reject) {
      const name = (file.name || '').toLowerCase();
      if (name.endsWith('.csv')) {
        const reader = new FileReader();
        reader.onload = function (e) {
          const rows = parseCSVText(String(e.target.result || ''));
          if (rows.length < 2) {
            reject(new Error('File CSV kosong atau tidak memiliki data responden.'));
            return;
          }
          resolve({
            fileName: file.name,
            sheetName: 'CSV',
            headers: rows[0],
            rawRows: rows.slice(1)
          });
        };
        reader.onerror = function () { reject(new Error('Gagal membaca file CSV.')); };
        reader.readAsText(file, 'utf-8');
        return;
      }

      if (typeof root.XLSX === 'undefined') {
        reject(new Error('Library SheetJS (XLSX) belum tersedia (mode offline). Gunakan file .csv atau buka dengan koneksi internet saat memuat .xlsx.'));
        return;
      }

      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          const data = new Uint8Array(e.target.result);
          const wb = root.XLSX.read(data, { type: 'array', cellDates: true });
          const sheetName = wb.SheetNames[0];
          const ws = wb.Sheets[sheetName];
          const aoa = root.XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
          if (aoa.length < 2) {
            reject(new Error('Sheet Excel kosong.'));
            return;
          }
          const headers = aoa[0].map(function (h) { return h === null ? '' : String(h); });
          const rawRows = aoa.slice(1).map(function (r) {
            return r.map(function (cell) {
              if (cell instanceof Date) {
                return cell.toISOString().replace('T', ' ').slice(0, 19);
              }
              return cell;
            });
          });
          resolve({
            fileName: file.name,
            sheetName: sheetName,
            headers: headers,
            rawRows: rawRows
          });
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = function () { reject(new Error('Gagal membaca file Excel.')); };
      reader.readAsArrayBuffer(file);
    });
  }

  function buildReportSheets(snapshot) {
    const critNames = snapshot.criteriaNames;
    const altNames = snapshot.altNames;
    const critAhp = snapshot.critAhp;
    const synth = snapshot.synth;
    const sup = snapshot.supermatrices;

    // 1. Ringkasan_Synthesis
    const sheetSummary = [
      ['AHP STUDIO — LAPORAN HASIL ANALISIS SPK (GAYA SUPER DECISIONS)'],
      ['Model', snapshot.modelName],
      ['Goal', snapshot.goalLabel],
      ['Mode Evaluasi Alternatif', snapshot.altEvalMode === 'ratings' ? 'AHP Ratings (Strict Mode)' : 'Pairwise Comparison'],
      ['Responden Valid', snapshot.cleaning ? snapshot.cleaning.summary.validRespondents : 'Input Manual'],
      ['Lambda Max', Number(critAhp.lambdaMax.toFixed(6))],
      ['Consistency Index (CI)', Number(critAhp.ci.toFixed(6))],
      ['Random Index (RI)', Number(critAhp.ri.toFixed(2))],
      ['Consistency Ratio (CR)', Number(critAhp.cr.toFixed(6))],
      ['Status Konsistensi', critAhp.isConsistent ? 'CONSISTENT (CR <= 0.10)' : 'INCONSISTENT (CR > 0.10)'],
      [],
      ['HASIL SYNTHESIS ALTERNATIF'],
      ['Rank', 'Alternatif', 'Ideals', 'Normals', 'Normals (%)', 'Raw']
    ];
    synth.items.forEach(function (it) {
      sheetSummary.push([
        it.rank,
        it.name,
        Number(it.ideal.toFixed(6)),
        Number(it.normal.toFixed(6)),
        Number((it.normal * 100).toFixed(2)),
        Number(it.raw.toFixed(6))
      ]);
    });
    sheetSummary.push([]);
    sheetSummary.push(['BOBOT PRIORITAS KRITERIA']);
    sheetSummary.push(['No', 'Kriteria', 'Bobot Prioritas', 'Persentase (%)', 'Weighted Sum']);
    critNames.forEach(function (c, i) {
      sheetSummary.push([
        i + 1,
        c,
        Number(critAhp.weights[i].toFixed(6)),
        Number((critAhp.weights[i] * 100).toFixed(2)),
        Number((critAhp.weightedSum[i] || 0).toFixed(6))
      ]);
    });

    // 2. Matriks_Pairwise_AIJ
    const sheetPairwise = [
      ['MATRIKS PERBANDINGAN BERPASANGAN KRITERIA (GROUP AIJ GEOMETRIC MEAN)'],
      ['Kriteria'].concat(critNames).concat(['Prioritas (Eigenvector)'])
    ];
    snapshot.criteriaMatrix.forEach(function (row, i) {
      sheetPairwise.push(
        [critNames[i]]
          .concat(row.map(function (v) { return Number(v.toFixed(6)); }))
          .concat([Number(critAhp.weights[i].toFixed(6))])
      );
    });

    // 3. Ratings_Strict_Alternatif
    const sheetAlt = [
      ['EVALUASI LOKAL ALTERNATIF PER KRITERIA'],
      ['Kriteria', 'Bobot Kriteria'].concat(
        altNames.flatMap(function (a) { return [a + ' (Mean/Skor)', a + ' (n)', a + ' (Local Priority)']; })
      )
    ];
    critNames.forEach(function (c, cIdx) {
      const row = [c, Number(critAhp.weights[cIdx].toFixed(6))];
      altNames.forEach(function (_, aIdx) {
        const meanVal = snapshot.ratingsMeans && snapshot.ratingsMeans[cIdx] ? snapshot.ratingsMeans[cIdx][aIdx] : 0;
        const nVal = snapshot.strictCounts && snapshot.strictCounts[cIdx] ? snapshot.strictCounts[cIdx][aIdx] : '-';
        const locVal = snapshot.altLocalMatrix[cIdx] ? snapshot.altLocalMatrix[cIdx][aIdx] : 0;
        row.push(Number(Number(meanVal).toFixed(4)), nVal, Number(locVal.toFixed(6)));
      });
      sheetAlt.push(row);
    });

    // 4. Supermatrix_Unweighted & 5. Supermatrix_Limit
    const nodeHeaders = ['Node (Cluster)'].concat(sup.nodes.map(function (n) { return n.label; }));
    const sheetUnweighted = [['UNWEIGHTED SUPERMATRIX'], nodeHeaders];
    const sheetLimit = [['LIMIT SUPERMATRIX'], nodeHeaders];
    sup.nodes.forEach(function (n, rIdx) {
      sheetUnweighted.push(
        [n.label + ' [' + n.cluster + ']'].concat(sup.unweighted[rIdx].map(function (v) { return Number(v.toFixed(6)); }))
      );
      sheetLimit.push(
        [n.label + ' [' + n.cluster + ']'].concat(sup.limit[rIdx].map(function (v) { return Number(v.toFixed(6)); }))
      );
    });

    // 6. Audit_Data_Cleaning
    const sheetAudit = [['AUDIT STRICT DATA CLEANING']];
    if (snapshot.cleaning) {
      const s = snapshot.cleaning.summary;
      sheetAudit.push(['Total Baris Data di Sheet', s.totalSheetDataRows]);
      sheetAudit.push(['Baris Kosong Dihapus', s.emptyRows]);
      sheetAudit.push(['Responden Non-Target Dihapus', s.excludedNonTarget]);
      sheetAudit.push(['Responden Valid (Bagian A)', s.validRespondents]);
      sheetAudit.push(['Sel Rating Dibuang oleh Strict Filter (Bagian B)', s.excludedRatingCells]);
      sheetAudit.push(['Responden Terdampak Strict Filter', s.affectedRespondentsByStrictFilter]);
      sheetAudit.push([]);
      sheetAudit.push(['DETAIL BARIS NON-TARGET']);
      sheetAudit.push(['Excel Row', 'Timestamp', 'Status', 'Alasan']);
      snapshot.cleaning.audit.excludedNonTargetRows.forEach(function (x) {
        sheetAudit.push([x.excelRow, x.timestamp, x.status, x.reason]);
      });
      sheetAudit.push([]);
      sheetAudit.push(['DETAIL SEL RATING DIKECUALIKAN (STRICT MODE)']);
      sheetAudit.push(['Excel Row', 'NIM', 'Aplikasi Dicentang', 'Kriteria', 'Aplikasi Dinilai', 'Skor Dibuang', 'Alasan']);
      snapshot.cleaning.audit.excludedRatingCells.forEach(function (x) {
        sheetAudit.push([x.excelRow, x.nim, x.declaredApps, x.criterion, x.alternative, x.rawValue, x.reason]);
      });
    } else {
      sheetAudit.push(['Mode input manual — tidak ada audit kuesioner Excel.']);
    }

    // 7. Sensitivity_Breakpoints
    const sheetSens = [
      ['ANALISIS SENSITIVITAS & TITIK KRITIS (RANK REVERSAL)'],
      ['Kriteria', 'Bobot Basis (%)', 'Titik Flip (%)', 'Urutan Sebelum', 'Urutan Sesudah', 'Ubah Peringkat #1?']
    ];
    (snapshot.allSensitivities || []).forEach(function (sr, cIdx) {
      if (sr.breakpoints.length === 0) {
        sheetSens.push([critNames[cIdx], Number((sr.baseWeight * 100).toFixed(2)), 'Stabil (Tidak ada flip)', '-', '-', 'Tidak']);
      } else {
        sr.breakpoints.forEach(function (bp) {
          sheetSens.push([
            critNames[cIdx],
            Number((sr.baseWeight * 100).toFixed(2)),
            Number((bp.weight * 100).toFixed(2)),
            bp.beforeOrder.join(' > '),
            bp.afterOrder.join(' > '),
            bp.isTopRankChange ? 'Ya' : 'Tidak (#2 vs #3)'
          ]);
        });
      }
    });

    return [
      { name: 'Ringkasan_Synthesis', rows: sheetSummary },
      { name: 'Matriks_Pairwise_AIJ', rows: sheetPairwise },
      { name: 'Ratings_Strict_Alternatif', rows: sheetAlt },
      { name: 'Supermatrix_Unweighted', rows: sheetUnweighted },
      { name: 'Supermatrix_Limit', rows: sheetLimit },
      { name: 'Audit_Data_Cleaning', rows: sheetAudit },
      { name: 'Sensitivity_Breakpoints', rows: sheetSens }
    ];
  }

  function exportExcelWorkbook(snapshot, baseFilename) {
    const sheets = buildReportSheets(snapshot);
    const stem = baseFilename || 'AHP_Studio_Laporan';

    if (typeof root.XLSX !== 'undefined') {
      const wb = root.XLSX.utils.book_new();
      sheets.forEach(function (sh) {
        const ws = root.XLSX.utils.aoa_to_sheet(sh.rows);
        root.XLSX.utils.book_append_sheet(wb, ws, sh.name.slice(0, 31));
      });
      root.XLSX.writeFile(wb, stem + '.xlsx');
      return 'xlsx';
    }

    // Offline fallback: SpreadsheetML (.xls) compatible with Microsoft Excel
    const escapeXml = function (s) {
      return String(s === null || s === undefined ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    };
    const xmlParts = [
      '<?xml version="1.0"?>',
      '<?mso-application progid="Excel.Sheet"?>',
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'
    ];
    sheets.forEach(function (sh) {
      xmlParts.push('<Worksheet ss:Name="' + escapeXml(sh.name.slice(0, 31)) + '"><Table>');
      sh.rows.forEach(function (row) {
        xmlParts.push('<Row>');
        row.forEach(function (cell) {
          const isNum = typeof cell === 'number' && isFinite(cell);
          xmlParts.push(
            '<Cell><Data ss:Type="' + (isNum ? 'Number' : 'String') + '">' + escapeXml(cell) + '</Data></Cell>'
          );
        });
        xmlParts.push('</Row>');
      });
      xmlParts.push('</Table></Worksheet>');
    });
    xmlParts.push('</Workbook>');
    const blob = new Blob([xmlParts.join('')], { type: 'application/vnd.ms-excel;charset=utf-8' });
    downloadBlob(blob, stem + '.xls');
    return 'xls-offline';
  }

  function prepareSerializedSvg(svgElement) {
    const clone = svgElement.cloneNode(true);
    const vb = svgElement.viewBox && svgElement.viewBox.baseVal;
    const w = (vb && vb.width) || Number(svgElement.getAttribute('width')) || 720;
    const h = (vb && vb.height) || Number(svgElement.getAttribute('height')) || 400;

    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    if (!clone.getAttribute('viewBox')) {
      clone.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    }
    clone.style.fontFamily = "'Segoe UI', Roboto, Arial, sans-serif";

    const firstChild = clone.firstElementChild;
    if (!firstChild || firstChild.tagName.toLowerCase() !== 'rect' || firstChild.getAttribute('fill') !== '#ffffff') {
      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('x', '0');
      bg.setAttribute('y', '0');
      bg.setAttribute('width', String(w));
      bg.setAttribute('height', String(h));
      bg.setAttribute('fill', '#ffffff');
      clone.insertBefore(bg, clone.firstChild);
    }

    return {
      svgText: new XMLSerializer().serializeToString(clone),
      width: w,
      height: h
    };
  }

  function exportSvgElement(svgElement, filename) {
    if (!svgElement) return;
    const prepared = prepareSerializedSvg(svgElement);
    const blob = new Blob([prepared.svgText], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, filename.endsWith('.svg') ? filename : filename + '.svg');
  }

  function exportSvgAsPng(svgElement, filename, scale) {
    if (!svgElement) return Promise.reject(new Error('Grafik SVG tidak ditemukan.'));
    const dpiScale = scale || 3;
    const prepared = prepareSerializedSvg(svgElement);

    return new Promise(function (resolve, reject) {
      const svgBlob = new Blob([prepared.svgText], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = function () {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(prepared.width * dpiScale);
          canvas.height = Math.round(prepared.height * dpiScale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(dpiScale, dpiScale);
          ctx.drawImage(img, 0, 0, prepared.width, prepared.height);
          URL.revokeObjectURL(url);
          canvas.toBlob(function (pngBlob) {
            if (!pngBlob) {
              reject(new Error('Gagal mengonversi grafik ke PNG.'));
              return;
            }
            downloadBlob(pngBlob, filename.endsWith('.png') ? filename : filename + '.png');
            resolve();
          }, 'image/png');
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Gagal merender SVG ke gambar PNG.'));
      };
      img.src = url;
    });
  }

  function generateJournalMarkdown(snapshot) {
    const lines = [];
    lines.push('### Tabel 1. Matriks Perbandingan Berpasangan Kriteria (Group AIJ)');
    lines.push('| Kriteria | ' + snapshot.criteriaNames.join(' | ') + ' | Bobot |');
    lines.push('| :--- | ' + snapshot.criteriaNames.map(function () { return ':---:'; }).join(' | ') + ' | :---: |');
    snapshot.criteriaMatrix.forEach(function (row, i) {
      lines.push(
        '| **' + snapshot.criteriaNames[i] + '** | ' +
        row.map(function (v) { return v.toFixed(4); }).join(' | ') +
        ' | **' + snapshot.critAhp.weights[i].toFixed(4) + '** (' + (snapshot.critAhp.weights[i] * 100).toFixed(2) + '%) |'
      );
    });
    lines.push('');
    lines.push(`> $\\lambda_{\\max} = ${snapshot.critAhp.lambdaMax.toFixed(4)}$, $\\text{CI} = ${snapshot.critAhp.ci.toFixed(4)}$, $\\text{CR} = ${snapshot.critAhp.cr.toFixed(4)}$ (${snapshot.critAhp.isConsistent ? 'Konsisten' : 'Tidak Konsisten'})`);
    lines.push('');
    lines.push('### Tabel 2. Hasil Akhir Synthesis Alternatif');
    lines.push('| Rank | Alternatif | Ideals | Normals | Raw |');
    lines.push('| :---: | :--- | :---: | :---: | :---: |');
    snapshot.synth.items.forEach(function (it) {
      lines.push(`| ${it.rank} | **${it.name}** | ${it.ideal.toFixed(4)} | ${it.normal.toFixed(4)} (${(it.normal * 100).toFixed(2)}%) | ${it.raw.toFixed(4)} |`);
    });
    return lines.join('\n');
  }

  function generateJournalLatex(snapshot) {
    const lines = [];
    lines.push('% Tabel Hasil Synthesis AHP (Siap Jurnal LaTeX)');
    lines.push('\\begin{table}[htbp]');
    lines.push('\\centering');
    lines.push('\\caption{Hasil Akhir Synthesis Prioritas Alternatif Metode AHP}');
    lines.push('\\begin{tabular}{clccc}');
    lines.push('\\hline');
    lines.push('\\textbf{Rank} & \\textbf{Alternatif} & \\textbf{Ideals} & \\textbf{Normals} & \\textbf{Raw} \\\\');
    lines.push('\\hline');
    snapshot.synth.items.forEach(function (it) {
      lines.push(`${it.rank} & ${it.name} & ${it.ideal.toFixed(4)} & ${it.normal.toFixed(4)} & ${it.raw.toFixed(4)} \\\\`);
    });
    lines.push('\\hline');
    lines.push('\\end{tabular}');
    lines.push('\\end{table}');
    lines.push('');
    lines.push('% Tabel Bobot Kriteria');
    lines.push('\\begin{table}[htbp]');
    lines.push('\\centering');
    lines.push(`\\caption{Bobot Kriteria AHP ($\\lambda_{\\max}=${snapshot.critAhp.lambdaMax.toFixed(4)}$, $\\text{CR}=${snapshot.critAhp.cr.toFixed(4)}$)}`);
    lines.push('\\begin{tabular}{lcc}');
    lines.push('\\hline');
    lines.push('\\textbf{Kriteria} & \\textbf{Bobot} & \\textbf{Persentase (\\%)} \\\\');
    lines.push('\\hline');
    snapshot.criteriaNames.forEach(function (c, i) {
      lines.push(`${c} & ${snapshot.critAhp.weights[i].toFixed(4)} & ${(snapshot.critAhp.weights[i] * 100).toFixed(2)}\\% \\\\`);
    });
    lines.push('\\hline');
    lines.push('\\end{tabular}');
    lines.push('\\end{table}');
    return lines.join('\n');
  }

  function exportProjectJson(state, filename) {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, filename || 'ahp-studio-project.json');
  }

  function parseProjectJson(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          const parsed = JSON.parse(String(e.target.result || ''));
          if (!parsed || !Array.isArray(parsed.criteria) || !Array.isArray(parsed.alternatives)) {
            reject(new Error('Format file proyek JSON tidak valid.'));
            return;
          }
          resolve(parsed);
        } catch (err) {
          reject(new Error('File JSON rusak atau tidak dapat dibaca.'));
        }
      };
      reader.onerror = function () { reject(new Error('Gagal membaca file proyek JSON.')); };
      reader.readAsText(file, 'utf-8');
    });
  }

  root.AHPStudio = root.AHPStudio || {};
  root.AHPStudio.IO = {
    parseCSVText: parseCSVText,
    parseUploadedFile: parseUploadedFile,
    exportExcelWorkbook: exportExcelWorkbook,
    exportSvgElement: exportSvgElement,
    exportSvgAsPng: exportSvgAsPng,
    generateJournalMarkdown: generateJournalMarkdown,
    generateJournalLatex: generateJournalLatex,
    exportProjectJson: exportProjectJson,
    parseProjectJson: parseProjectJson
  };
})(typeof window !== 'undefined' ? window : globalThis);

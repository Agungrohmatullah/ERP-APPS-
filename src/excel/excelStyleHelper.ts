import ExcelJS from 'exceljs';

export type SheetCategory = 'MASTER' | 'TRANSAKSI' | 'BACKUP';

export interface ColumnDef {
  header: string;
  key: string;
  width: number;
  wrapText?: boolean;
  numFmt?: 'CURRENCY' | 'NUMBER' | 'PERCENT' | 'DATE';
  align?: 'left' | 'center' | 'right';
}

export interface DropdownRule {
  colIndex1Based: number; // 1 = A, 2 = B, etc.
  values: string[];
  allowBlank?: boolean;
}

const TAB_COLORS: Record<SheetCategory, string> = {
  MASTER: 'FF16A34A',
  TRANSAKSI: 'FF2563EB',
  BACKUP: 'FFEA580C',
};

export function createStyledWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'KanvasBuku ERP UMKM';
  wb.created = new Date();
  return wb;
}

export function applySheetStyling(
  ws: ExcelJS.Worksheet,
  columns: ColumnDef[],
  rows: Record<string, unknown>[],
  options: {
    category: SheetCategory;
    dropdowns?: DropdownRule[];
    minRowsForValidation?: number;
  }
): void {
  ws.properties.tabColor = { argb: TAB_COLORS[options.category] };

  ws.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width,
  }));

  // Populate rows starting at Row 2 (Row 1 is header)
  rows.forEach((rowObj) => {
    const values = columns.map((c) => {
      const v = rowObj[c.key];
      return v === undefined || v === null ? '' : v;
    });
    ws.addRow(values);
  });

  // Header styling (Row 1)
  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F766E' },
    };
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Data row styling (zebra + border + format)
  const totalRows = Math.max(rows.length + 1, options.minRowsForValidation || 1);
  for (let r = 2; r <= rows.length + 1; r++) {
    const row = ws.getRow(r);
    const isZebra = r % 2 === 1;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colDef = columns[colNumber - 1];
      if (!colDef) return;
      if (isZebra) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      }
      cell.font = {
        name: 'Calibri',
        size: 10,
        color: { argb: 'FF0F172A' },
      };
      cell.alignment = {
        vertical: 'top',
        horizontal:
          colDef.align ||
          (colDef.numFmt === 'CURRENCY' ||
          colDef.numFmt === 'NUMBER' ||
          colDef.numFmt === 'PERCENT'
            ? 'right'
            : 'left'),
        wrapText: Boolean(colDef.wrapText),
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
      if (colDef.numFmt === 'CURRENCY') {
        cell.numFmt = '"Rp"#,##0';
      } else if (colDef.numFmt === 'NUMBER') {
        cell.numFmt = '#,##0.##';
      } else if (colDef.numFmt === 'PERCENT') {
        cell.numFmt = '0%';
      } else if (colDef.numFmt === 'DATE') {
        cell.numFmt = 'dd/mm/yyyy';
      }
    });
  }

  // Dropdown validations
  if (options.dropdowns && options.dropdowns.length > 0) {
    const maxValRow = Math.max(totalRows + 50, 100);
    options.dropdowns.forEach((rule) => {
      const formula = `"${rule.values.join(',')}"`;
      for (let r = 2; r <= maxValRow; r++) {
        const cell = ws.getRow(r).getCell(rule.colIndex1Based);
        cell.dataValidation = {
          type: 'list',
          allowBlank: rule.allowBlank ?? true,
          formulae: [formula],
          showErrorMessage: true,
          errorTitle: 'Pilihan tidak valid',
          error: 'Pilih salah satu nilai dari daftar dropdown.',
        };
      }
    });
  }

  // Freeze A2
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  // AutoFilter Row 1
  if (columns.length > 0) {
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columns.length },
    };
  }

  // Print Setup
  ws.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.4,
      right: 0.4,
      top: 0.5,
      bottom: 0.5,
      header: 0.25,
      footer: 0.25,
    },
  };
  ws.pageSetup.printTitlesRow = '1:1';
}

export async function workbookToUint8Array(wb: ExcelJS.Workbook): Promise<Uint8Array> {
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

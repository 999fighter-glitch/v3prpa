/**
 * ============================================================================
 * GOOGLE APPS SCRIPT: MIRROR SHEET & JANA UNIQ ID ("PPP00" + NOID)
 * Sistem Permohonan Jadual Tugas PPP U5
 * ============================================================================
 * ARAHAN PENGGUNAAN RINGKAS:
 * 1. Cipta / namakan terlebih dahulu helaian (tab) Mirror anda di Google Sheets
 *    (Contoh: "MIRROR JADUAL" atau apa-apa nama pilihan anda).
 * 2. Masukkan NAMA SHEET MIRROR tersebut pada pemboleh ubah MIRROR_SHEET_NAME
 *    di bawah (dibiarkan kosong "" supaya anda kemaskini secara manual).
 * 3. Jalankan fungsi `janaUniqIdDariListNama` untuk menjana UNIQ ID ("PPP00" + NOID)
 *    pada helaian senarai nama anda.
 * 4. Jalankan fungsi `syncMirrorSheetByUniqId` untuk menyalin & menyusun data
 *    ke dalam sheet Mirror mengikut urutan UNIQ ID.
 * 5. Jalankan fungsi `setupAutoMirrorTrigger` sekali sahaja jika mahu sheet Mirror
 *    dikemaskini secara automatik setiap kali terdapat perubahan data.
 * ============================================================================
 */

// ============================================================================
// >>> [TUKAR DI SINI] TETAPAN MANUAL NAMA SHEET MIRROR (WAJIB DIISI) <<<
// Dibiarkan kosong "" secara lalai. Sila isi nama tab sheet Mirror yang
// SUDAH anda namakan di dalam Google Sheets (Contoh: "MIRROR JADUAL").
// ============================================================================
var MIRROR_SHEET_NAME = "";

// >>> [PILIHAN] NAMA SHEET SUMBER DATA JADUAL TUGAS <<<
// Biarkan kosong "" untuk kesan helaian 'TUGAS PPPU5 ...' aktif/terkini secara automatik,
// atau masukkan nama helaian sumber secara manual (Contoh: "TUGAS PPPU5 01/12/2026 - 15/12/2026").
var MIRROR_SOURCE_SHEET_NAME = "";

// >>> NAMA SHEET SENARAI NAMA YANG MENGANDUNGI / UNTUK DIJANA UNIQ ID <<<
var MIRROR_STAFF_LIST_SHEET_NAME = "Senarai Nama PPPU5";

// true  = Paparkan semua nama daripada Senarai Nama mengikut susunan UNIQ ID (termasuk yang belum isi borang)
// false = Paparkan pemohon yang sudah menghantar borang sahaja mengikut susunan UNIQ ID
var MIRROR_INCLUDE_UNSUBMITTED_STAFF = true;


/**
 * 1. FUNGSI JANA UNIQ ID DARI LIST NAMA BARU ("PPP00" + NOID)
 * - Membaca lajur NO / NO ID / BIL (atau nombor turutan baris dalam senarai jika tiada lajur NO).
 * - Mencipta lajur "UNIQ ID" secara automatik jika belum wujud.
 * - Format UNIQ ID: "PPP00" + NOID (Contoh: NOID 1 -> PPP001, NOID 12 -> PPP0012).
 */
function janaUniqIdDariListNama(customSheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet aktif tidak dijumpai.");
  }

  var targetName = String(customSheetName || MIRROR_STAFF_LIST_SHEET_NAME || "").trim();
  var sheet = findSheetCaseInsensitive_(ss, targetName) || ss.getActiveSheet();
  if (!sheet) {
    throw new Error("Helaian senarai nama tidak dijumpai.");
  }

  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(1, sheet.getLastColumn());
  if (lastRow < 2) {
    notifyMirrorUser_("Tiada rekod nama dijumpai pada helaian '" + sheet.getName() + "' (baris 2 ke bawah kosong).");
    return { status: "empty", sheetName: sheet.getName(), totalGenerated: 0 };
  }

  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normHeaders = headers.map(function (h) {
    return String(h || "").replace(/\s+/g, " ").trim().toUpperCase();
  });

  var noColIdx = findMirrorHeaderIdx_(normHeaders, ["NO ID", "NOID", "NO", "NO.", "BIL", "ID"], -1);
  var nameColIdx = findMirrorHeaderIdx_(normHeaders, ["NAMA", "NAMA PEMOHON", "NAMA PENUH", "NAMA PPP"], -1);
  var uniqColIdx = findMirrorHeaderIdx_(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID"], -1);

  // Jika lajur Nama tiada nama header tepat, guna lajur ke-2 jika lebih dari 1 lajur, atau lajur pertama
  if (nameColIdx === -1) {
    nameColIdx = lastCol >= 2 ? 1 : 0;
  }

  // Cipta lajur "UNIQ ID" di hujung kanan jika belum ada
  if (uniqColIdx === -1) {
    uniqColIdx = lastCol;
    var newUniqColNum = uniqColIdx + 1;
    sheet.getRange(1, newUniqColNum)
      .setValue("UNIQ ID")
      .setFontWeight("bold")
      .setBackground("#0288d1")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
  }

  var numRows = lastRow - 1;
  var readCols = Math.max(lastCol, uniqColIdx + 1);
  var rows = sheet.getRange(2, 1, numRows, readCols).getDisplayValues();
  var outputUniqIds = [];
  var seqNo = 1;
  var generatedCount = 0;

  for (var i = 0; i < rows.length; i++) {
    var namaVal = String(rows[i][nameColIdx] || "").trim();
    if (!namaVal) {
      outputUniqIds.push([""]);
      continue;
    }

    var rawNoId = noColIdx !== -1 ? String(rows[i][noColIdx] || "").trim() : "";
    var noId = rawNoId !== "" ? rawNoId : String(seqNo);
    var uniqId = "PPP00" + noId;

    outputUniqIds.push([uniqId]);
    seqNo++;
    generatedCount++;
  }

  var uniqColNumber = uniqColIdx + 1;
  var targetRange = sheet.getRange(2, uniqColNumber, outputUniqIds.length, 1);
  targetRange.setNumberFormat("@");
  targetRange.setValues(outputUniqIds);

  Logger.log("Berjaya menjana " + generatedCount + " UNIQ ID di helaian '" + sheet.getName() + "'.");
  return {
    status: "ok",
    sheetName: sheet.getName(),
    totalGenerated: generatedCount
  };
}


/**
 * 2. FUNGSI MIRROR DATA KE SHEET YANG SUDAH DINAMAKAN (DISUSUN IKUT UNIQ ID)
 * - Menggunakan nama helaian pada MIRROR_SHEET_NAME (mesti diisi oleh user secara manual).
 * - Membaca helaian sumber & menyusun semula baris mengikut urutan semula jadi UNIQ ID
 *   (PPP001, PPP002, ..., PPP009, PPP0010).
 */
function syncMirrorSheetByUniqId(ssParam, sourceSheetParam) {
  var ss = ssParam || SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet aktif tidak dijumpai.");
  }

  var targetMirrorName = String(MIRROR_SHEET_NAME || "").trim();
  if (!targetMirrorName) {
    var missingNameMsg =
      "Nama sheet Mirror belum diisi! Sila buka Kod Apps Script dan masukkan nama sheet Mirror yang anda sudah namakan pada baris:\n\n" +
      'var MIRROR_SHEET_NAME = "NAMA_SHEET_MIRROR_ANDA";';
    notifyMirrorUser_(missingNameMsg);
    return { status: "error", message: missingNameMsg };
  }

  var mirrorSheet = findSheetCaseInsensitive_(ss, targetMirrorName);
  if (!mirrorSheet) {
    var notFoundMsg =
      "Sheet Mirror '" + targetMirrorName + "' tidak dijumpai.\n\n" +
      "Sila pastikan tab helaian '" + targetMirrorName + "' sudah wujud / dinamakan dengan ejaan yang tepat di Google Sheets anda.";
    notifyMirrorUser_(notFoundMsg);
    return { status: "error", message: notFoundMsg };
  }

  var sourceSheet = resolveMirrorSourceSheet_(ss, sourceSheetParam, targetMirrorName);
  if (!sourceSheet) {
    var noSourceMsg =
      "Helaian sumber jadual tugas (TUGAS PPPU5 ...) tidak dijumpai. " +
      "Anda juga boleh menetapkan nama helaian sumber secara manual pada MIRROR_SOURCE_SHEET_NAME.";
    notifyMirrorUser_(noSourceMsg);
    return { status: "error", message: noSourceMsg };
  }

  if (sourceSheet.getSheetId() === mirrorSheet.getSheetId()) {
    var sameSheetMsg = "Sheet sumber dan Sheet Mirror tidak boleh sama ('" + mirrorSheet.getName() + "').";
    notifyMirrorUser_(sameSheetMsg);
    return { status: "error", message: sameSheetMsg };
  }

  // Baca senarai staf & UNIQ ID daripada helaian Senarai Nama
  var staffInfo = readMirrorStaffDirectory_(ss);

  // Baca header & data helaian sumber
  var srcLastCol = Math.max(1, sourceSheet.getLastColumn());
  var srcLastRow = sourceSheet.getLastRow();
  var srcHeaders = sourceSheet.getRange(1, 1, 1, srcLastCol).getDisplayValues()[0];
  var normSrcHeaders = srcHeaders.map(function (h) {
    return String(h || "").replace(/\s+/g, " ").trim().toUpperCase();
  });

  var srcUniqIdx = findMirrorHeaderIdx_(normSrcHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID"], -1);
  var srcNameIdx = findMirrorHeaderIdx_(normSrcHeaders, ["NAMA PEMOHON", "NAMA", "NAMA PENUH", "NAMA PPP"], 3);
  var srcEmailIdx = findMirrorHeaderIdx_(normSrcHeaders, ["EMAIL ADDRESS", "EMAIL", "EMEL"], 1);
  if (srcNameIdx >= srcHeaders.length) {
    srcNameIdx = findMirrorHeaderIdx_(normSrcHeaders, ["NAMA PEMOHON", "NAMA"], 0);
  }

  var sourceRowsByName = {};
  var extraSourceRows = [];

  if (srcLastRow >= 2) {
    var srcValues = sourceSheet.getRange(2, 1, srcLastRow - 1, srcLastCol).getDisplayValues();
    for (var r = 0; r < srcValues.length; r++) {
      var row = srcValues[r];
      var rowName = normalizeMirrorName_(row[srcNameIdx]);
      var rowUniq = srcUniqIdx !== -1 ? String(row[srcUniqIdx] || "").trim().toUpperCase() : "";
      if (!rowName && !rowUniq) continue;

      var recordObj = {
        rawRow: row,
        nameUpper: rowName,
        sourceUniqId: rowUniq
      };

      if (rowName && !sourceRowsByName[rowName]) {
        sourceRowsByName[rowName] = recordObj;
      } else {
        extraSourceRows.push(recordObj);
      }
    }
  }

  // Tentukan susunan header di sheet Mirror (pastikan UNIQ ID di Lajur A jika belum ada dalam sumber)
  var prependUniqCol = srcUniqIdx === -1;
  var mirrorHeaders = prependUniqCol ? ["UNIQ ID"].concat(srcHeaders) : srcHeaders.slice();

  var combinedRows = [];
  var matchedNames = {};

  if (MIRROR_INCLUDE_UNSUBMITTED_STAFF && staffInfo.list.length > 0) {
    for (var s = 0; s < staffInfo.list.length; s++) {
      var staff = staffInfo.list[s];
      var matched = staff.nameUpper ? sourceRowsByName[staff.nameUpper] : null;
      if (matched) {
        matchedNames[staff.nameUpper] = true;
      }
      var finalUniq = staff.uniqId || (matched ? matched.sourceUniqId : "") || "";
      var baseRow;

      if (matched) {
        baseRow = matched.rawRow.slice();
      } else {
        baseRow = createEmptyArray_(srcHeaders.length);
        if (srcNameIdx >= 0 && srcNameIdx < baseRow.length) {
          baseRow[srcNameIdx] = staff.namaAsal || staff.nameUpper;
        }
        if (srcEmailIdx >= 0 && srcEmailIdx < baseRow.length && staff.email) {
          baseRow[srcEmailIdx] = staff.email;
        }
      }

      var finalRow = prependUniqCol ? [finalUniq].concat(baseRow) : setRowUniqValue_(baseRow, srcUniqIdx, finalUniq);
      combinedRows.push({
        uniqId: finalUniq,
        nameUpper: staff.nameUpper,
        values: finalRow
      });
    }
  }

  // Masukkan pemohon dari helaian sumber yang tiada dalam Senarai Nama (atau semua jika MIRROR_INCLUDE_UNSUBMITTED_STAFF = false)
  var allSourceKeys = Object.keys(sourceRowsByName);
  for (var k = 0; k < allSourceKeys.length; k++) {
    var keyName = allSourceKeys[k];
    if (matchedNames[keyName]) continue;
    var srcRec = sourceRowsByName[keyName];
    var staffMatch = staffInfo.byName[keyName];
    var resolvedUniq = (staffMatch && staffMatch.uniqId) || srcRec.sourceUniqId || "";
    var outRow = prependUniqCol
      ? [resolvedUniq].concat(srcRec.rawRow)
      : setRowUniqValue_(srcRec.rawRow.slice(), srcUniqIdx, resolvedUniq);
    combinedRows.push({
      uniqId: resolvedUniq,
      nameUpper: keyName,
      values: outRow
    });
  }

  for (var ex = 0; ex < extraSourceRows.length; ex++) {
    var exRec = extraSourceRows[ex];
    var exStaff = exRec.nameUpper ? staffInfo.byName[exRec.nameUpper] : null;
    var exUniq = (exStaff && exStaff.uniqId) || exRec.sourceUniqId || "";
    var exRow = prependUniqCol
      ? [exUniq].concat(exRec.rawRow)
      : setRowUniqValue_(exRec.rawRow.slice(), srcUniqIdx, exUniq);
    combinedRows.push({
      uniqId: exUniq,
      nameUpper: exRec.nameUpper,
      values: exRow
    });
  }

  // Susun mengikut UNIQ ID secara semula jadi (PPP001, PPP002, ..., PPP0010)
  combinedRows.sort(function (a, b) {
    return compareUniqIdNatural_(a.uniqId, b.uniqId, a.nameUpper, b.nameUpper);
  });

  var tableRows = [mirrorHeaders];
  for (var outIdx = 0; outIdx < combinedRows.length; outIdx++) {
    tableRows.push(combinedRows[outIdx].values);
  }

  mirrorSheet.clearContents();
  var mirrorUniqColNum = prependUniqCol ? 1 : (srcUniqIdx + 1);
  mirrorSheet.getRange(1, mirrorUniqColNum, tableRows.length, 1).setNumberFormat("@");
  mirrorSheet.getRange(1, 1, tableRows.length, mirrorHeaders.length).setValues(tableRows);

  mirrorSheet.getRange(1, 1, 1, mirrorHeaders.length)
    .setFontWeight("bold")
    .setBackground("#0288d1")
    .setFontColor("#ffffff")
    .setHorizontalAlignment("center");
  mirrorSheet.setFrozenRows(1);

  Logger.log(
    "Mirror berjaya dikemaskini ke '" + mirrorSheet.getName() + "' daripada sumber '" +
    sourceSheet.getName() + "' (" + combinedRows.length + " baris disusun ikut UNIQ ID)."
  );

  return {
    status: "ok",
    mirrorSheetName: mirrorSheet.getName(),
    sourceSheetName: sourceSheet.getName(),
    totalRows: combinedRows.length
  };
}


/**
 * 3. AUTO-SYNC APABILA DATA SHEET DIEDIT (TRIGGER DIPASANG)
 */
function onEditMirrorAutoSync(e) {
  try {
    var mirrorName = String(MIRROR_SHEET_NAME || "").trim();
    if (!mirrorName) return;
    var ss = (e && e.source) ? e.source : SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) return;
    var editedSheet = e && e.range ? e.range.getSheet() : null;
    if (editedSheet && editedSheet.getName().trim().toUpperCase() === mirrorName.toUpperCase()) {
      return; // Elakkan gelung suntingan pada sheet Mirror sendiri
    }
    syncMirrorSheetByUniqId(ss, null);
  } catch (err) {
    Logger.log("Auto-mirror ralat: " + (err ? err.toString() : ""));
  }
}


/**
 * 4. PASANG TRIGGER AUTO-MIRROR (JALANKAN SEKALI SAHAJA)
 */
function setupAutoMirrorTrigger() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet aktif tidak dijumpai.");
  }

  var existingTriggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existingTriggers.length; i++) {
    if (existingTriggers[i].getHandlerFunction() === "onEditMirrorAutoSync") {
      ScriptApp.deleteTrigger(existingTriggers[i]);
    }
  }

  ScriptApp.newTrigger("onEditMirrorAutoSync")
    .forSpreadsheet(ss)
    .onEdit()
    .create();

  notifyMirrorUser_("Trigger Auto-Mirror ('onEditMirrorAutoSync') berjaya diaktifkan! Setiap kemaskini akan menyusun semula sheet Mirror mengikut UNIQ ID.");
}


/**
 * 5. MENU PANTAS DI TOOLBAR GOOGLE SHEETS (MUNCUL AUTOMATIK BILA SHEET DIBUKA)
 */
function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("Menu Mirror PPP U5")
      .addItem("1. Jana UNIQ ID (PPP00+NOID)", "janaUniqIdDariListNama")
      .addItem("2. Kemaskini Sheet Mirror Sekarang", "syncMirrorSheetByUniqId")
      .addItem("3. Aktifkan Auto-Mirror Trigger", "setupAutoMirrorTrigger")
      .addToUi();
  } catch (e) {}
}


// ============================================================================
// FUNGSI BANTUAN DALAMAN (HELPER FUNCTIONS)
// ============================================================================

function findSheetCaseInsensitive_(ss, name) {
  if (!ss || !name) return null;
  var exact = ss.getSheetByName(name);
  if (exact) return exact;
  var targetUpper = String(name).trim().toUpperCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getName() || "").trim().toUpperCase() === targetUpper) {
      return sheets[i];
    }
  }
  return null;
}

function findMirrorHeaderIdx_(normalizedHeaders, candidates, fallbackIdx) {
  for (var c = 0; c < candidates.length; c++) {
    var target = String(candidates[c]).replace(/\s+/g, " ").trim().toUpperCase();
    for (var i = 0; i < normalizedHeaders.length; i++) {
      if (normalizedHeaders[i] === target) {
        return i;
      }
    }
  }
  return fallbackIdx;
}

function normalizeMirrorName_(val) {
  return String(val || "").replace(/\s+/g, " ").trim().toUpperCase();
}

function resolveMirrorSourceSheet_(ss, sourceSheetParam, mirrorName) {
  if (sourceSheetParam && sourceSheetParam.getName().trim().toUpperCase() !== mirrorName.toUpperCase()) {
    return sourceSheetParam;
  }

  var manualSource = String(MIRROR_SOURCE_SHEET_NAME || "").trim();
  if (manualSource) {
    return findSheetCaseInsensitive_(ss, manualSource);
  }

  var mirrorUpper = String(mirrorName || "").trim().toUpperCase();
  var staffUpper = String(MIRROR_STAFF_LIST_SHEET_NAME || "").trim().toUpperCase();

  try {
    var active = ss.getActiveSheet();
    if (active) {
      var activeUpper = active.getName().trim().toUpperCase();
      if (
        activeUpper !== mirrorUpper &&
        activeUpper !== "SETTINGS" &&
        activeUpper !== staffUpper &&
        activeUpper.indexOf("TUGAS PPPU5") === 0
      ) {
        return active;
      }
    }
  } catch (e) {}

  var sheets = ss.getSheets();
  var lastDutySheet = null;
  for (var i = 0; i < sheets.length; i++) {
    var sName = sheets[i].getName().trim();
    var sUpper = sName.toUpperCase();
    if (sUpper === mirrorUpper || sUpper === "SETTINGS" || sUpper === staffUpper) continue;
    if (sUpper.indexOf("TUGAS PPPU5") === 0) {
      lastDutySheet = sheets[i];
    }
  }
  return lastDutySheet;
}

function readMirrorStaffDirectory_(ss) {
  var list = [];
  var byName = {};
  var staffSheet =
    findSheetCaseInsensitive_(ss, MIRROR_STAFF_LIST_SHEET_NAME) ||
    findSheetCaseInsensitive_(ss, "Senarai Nama PPP") ||
    findSheetCaseInsensitive_(ss, "Senarai Nama PPP U5");

  if (!staffSheet || staffSheet.getLastRow() < 2) {
    return { list: list, byName: byName };
  }

  var lastCol = Math.max(1, staffSheet.getLastColumn());
  var headers = staffSheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normHeaders = headers.map(function (h) {
    return String(h || "").replace(/\s+/g, " ").trim().toUpperCase();
  });

  var uniqIdx = findMirrorHeaderIdx_(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID"], -1);
  var noIdx = findMirrorHeaderIdx_(normHeaders, ["NO ID", "NOID", "NO", "NO.", "BIL", "ID"], -1);
  var nameIdx = findMirrorHeaderIdx_(normHeaders, ["NAMA", "NAMA PEMOHON", "NAMA PENUH", "NAMA PPP"], 1);
  var emailIdx = findMirrorHeaderIdx_(normHeaders, ["EMAIL", "EMAIL ADDRESS", "EMEL"], 0);
  var phoneIdx = findMirrorHeaderIdx_(normHeaders, ["NO TELEFON", "NO. TELEFON", "TELEFON", "NO TEL"], 2);

  if (nameIdx >= lastCol) nameIdx = lastCol >= 2 ? 1 : 0;

  var rows = staffSheet.getRange(2, 1, staffSheet.getLastRow() - 1, lastCol).getDisplayValues();
  var seq = 1;
  for (var i = 0; i < rows.length; i++) {
    var rawName = String(rows[i][nameIdx] || "").trim();
    var nameUpper = normalizeMirrorName_(rawName);
    if (!nameUpper) continue;

    var rawUniq = uniqIdx !== -1 ? String(rows[i][uniqIdx] || "").trim().toUpperCase() : "";
    var rawNo = noIdx !== -1 ? String(rows[i][noIdx] || "").trim() : "";
    var resolvedUniq = rawUniq || ("PPP00" + (rawNo !== "" ? rawNo : String(seq)));
    var emailVal = emailIdx !== -1 && emailIdx < lastCol ? String(rows[i][emailIdx] || "").trim() : "";
    var phoneVal = phoneIdx !== -1 && phoneIdx < lastCol ? String(rows[i][phoneIdx] || "").trim() : "";

    var entry = {
      uniqId: resolvedUniq,
      namaAsal: rawName,
      nameUpper: nameUpper,
      email: emailVal,
      noTelefon: phoneVal
    };
    list.push(entry);
    byName[nameUpper] = entry;
    seq++;
  }

  return { list: list, byName: byName };
}

function compareUniqIdNatural_(uniqA, uniqB, nameA, nameB) {
  var aStr = String(uniqA || "").trim().toUpperCase();
  var bStr = String(uniqB || "").trim().toUpperCase();

  if (!aStr && !bStr) return String(nameA || "").localeCompare(String(nameB || ""));
  if (!aStr) return 1;
  if (!bStr) return -1;

  var aNumMatch = aStr.match(/^([A-Z]+?)0*(\d+)$/);
  var bNumMatch = bStr.match(/^([A-Z]+?)0*(\d+)$/);

  if (aNumMatch && bNumMatch && aNumMatch[1] === bNumMatch[1]) {
    var diff = parseInt(aNumMatch[2], 10) - parseInt(bNumMatch[2], 10);
    if (diff !== 0) return diff;
  }

  // Bandingkan angka hujung jika kedua-duanya bermula dengan PPP00
  if (aStr.indexOf("PPP00") === 0 && bStr.indexOf("PPP00") === 0) {
    var aTail = Number(aStr.slice(5));
    var bTail = Number(bStr.slice(5));
    if (!isNaN(aTail) && !isNaN(bTail) && aTail !== bTail) {
      return aTail - bTail;
    }
  }

  var cmp = aStr.localeCompare(bStr);
  return cmp !== 0 ? cmp : String(nameA || "").localeCompare(String(nameB || ""));
}

function createEmptyArray_(len) {
  var arr = [];
  for (var i = 0; i < len; i++) arr.push("");
  return arr;
}

function setRowUniqValue_(row, uniqIdx, uniqVal) {
  if (uniqIdx >= 0 && uniqIdx < row.length) {
    row[uniqIdx] = uniqVal;
  }
  return row;
}

function notifyMirrorUser_(msg) {
  Logger.log(msg);
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {}
}

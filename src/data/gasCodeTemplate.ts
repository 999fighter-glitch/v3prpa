export const PROJECT_SHARED_URL =
  'https://ais-pre-mi4b2guiirsa3dzygt2nyo-258571690397.asia-southeast1.run.app';

export const UPDATED_GAS_CODE = `/**
 * Google Apps Script Backend untuk Permohonan Jadual Tugas PPP U5
 * - Menyokong deploy terus HTML ("Index.html") di dalam Google Apps Script (HtmlService + google.script.run)
 * - Menyokong juga API luaran (doGet / doPost JSON)
 * - Automatik mengesan Active Sheet apabila Google Sheet disalin (Make a copy) ke akaun Google lain
 * - Menyemak & mengesahkan folder rujukan Google Drive untuk Surat Kelulusan
 * - Memuat naik fail Surat Kelulusan ke subfolder mengikut Tempoh Tugasan & simpan pautan fail ke Sheet
 */

var PROJECT_WEB_APP_URL = "https://ais-pre-mi4b2guiirsa3dzygt2nyo-258571690397.asia-southeast1.run.app";
var DEFAULT_GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbw1dKOpSJYoiy6TCb_MPJgFLqEBIJViYGomYPqiB3hlq3YfRJaYTPNzfeKVPvu6ix_btw/exec";
var DEFAULT_BANNER_LOGO_URL = "https://ais-pre-7tcn55bgofr3n6meysstl3-258571690397.asia-southeast1.run.app/assets/aistudio/RefineUpgrade_Logo_7d07d3af.jpg";

// ============================================================================
// >>> [TUKAR DI SINI] LINK FOLDER GOOGLE DRIVE UNTUK SURAT KELULUSAN <<<
// Tampal URL folder atau Folder ID Google Drive akaun anda di bawah:
// Contoh: "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz"
// ============================================================================
var DEFAULT_APPROVAL_FOLDER_URL = "https://drive.google.com/drive/folders/1uzm7dR-aCCh6u_xTqFsL532g6aXgkVRoNVX3SsUnKnvEEGFAR_SqY8sU9dXrtxph4o1bDv3f";

// ID & URL Google Sheet Rujukan Rasmi (Fallback jika skrip tidak terikat pada mana-mana Sheet)
// Kosongkan DEFAULT_SPREADSHEET_URL = "" untuk menggunakan Active Spreadsheet (Sheet semasa) secara automatik
var DEFAULT_SPREADSHEET_ID = "1DE-YQdkf6l8dhb-iv6GYOXnAsIEpFKKChzMOVV6GgqA";
var DEFAULT_SPREADSHEET_URL = "";
var DEFAULT_STAFF_DIRECTORY_GID = 508352913;
var DEFAULT_STAFF_DIRECTORY_URL = "https://docs.google.com/spreadsheets/d/1DE-YQdkf6l8dhb-iv6GYOXnAsIEpFKKChzMOVV6GgqA/edit?gid=508352913#gid=508352913";
var STAFF_DIRECTORY_SHEET_NAME = "ROSTER NAMA";

// ============================================================================
// >>> [TUKAR DI SINI] TETAPAN DUAL SHEET (SIMPAN DATA KE DUA SHEET BERBEZA) <<<
// Kosongkan "" jika tidak guna, atau isi URL Google Sheet Kedua & Nama Tab Pilihan
// ============================================================================
var DEFAULT_SECONDARY_SPREADSHEET_URL = "";
var DEFAULT_SECONDARY_SHEET_NAME = "";

// ============================================================================
// >>> [TUKAR DI SINI] TETAPAN MANUAL NAMA SHEET MIRROR (DIKOSONGKAN) <<<
// Dibiarkan kosong "" secara lalai. Masukkan NAMA SHEET MIRROR yang anda sudah
// namakan di Google Sheets (Contoh: "MIRROR JADUAL") secara manual.
// ============================================================================
var MIRROR_SHEET_NAME = "";
var MIRROR_SOURCE_SHEET_NAME = "";
var MIRROR_STAFF_LIST_SHEET_NAME = STAFF_DIRECTORY_SHEET_NAME;
var MIRROR_INCLUDE_UNSUBMITTED_STAFF = true;

function isSystemSheetName(name) {
  var trimmed = String(name || "").trim();
  var mirrorUpper = String(MIRROR_SHEET_NAME || "").trim().toUpperCase();
  var secTabUpper = String(DEFAULT_SECONDARY_SHEET_NAME || "").trim().toUpperCase();
  return (
    trimmed === "SETTINGS" ||
    trimmed === STAFF_DIRECTORY_SHEET_NAME ||
    trimmed === "ROSTER NAMA" ||
    (mirrorUpper !== "" && trimmed.toUpperCase() === mirrorUpper) ||
    (secTabUpper !== "" && trimmed.toUpperCase() === secTabUpper) ||
    /^Form Responses/i.test(trimmed)
  );
}

function extractSpreadsheetId(urlOrId) {
  if (!urlOrId) return "";
  var raw = String(urlOrId).trim();
  var match = raw.match(/\\/d\\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(raw)) return raw;
  return "";
}

function getTargetSpreadsheet(customUrl) {
  try {
    if (DEFAULT_SPREADSHEET_URL && DEFAULT_SPREADSHEET_URL.indexOf("/d/") !== -1) {
      var defaultId = extractSpreadsheetId(DEFAULT_SPREADSHEET_URL);
      if (defaultId) {
        return SpreadsheetApp.openById(defaultId);
      }
    }
    // Jika skrip terikat (Container-Bound) pada Google Sheet (termasuk salinan di akaun lain), utamakan Active Spreadsheet
    var activeSs = SpreadsheetApp.getActiveSpreadsheet();
    if (activeSs) {
      return activeSs;
    }
    if (customUrl && customUrl.indexOf("/d/") !== -1) {
      var customId = extractSpreadsheetId(customUrl);
      if (customId) {
        return SpreadsheetApp.openById(customId);
      }
    }
    return SpreadsheetApp.openById(DEFAULT_SPREADSHEET_ID);
  } catch (e) {
    return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(DEFAULT_SPREADSHEET_ID);
  }
}

function stripSheetGid(url) {
  if (!url) return "";
  return String(url)
    .trim()
    .replace(/#gid=\\d+/gi, "")
    .replace(/([?&])gid=\\d+(&|$)/g, function(_, prefix, suffix) {
      return suffix === "&" ? prefix : "";
    })
    .replace(/[?&]+$/, "");
}

function getSpreadsheetBaseUrl(ss, fallbackUrl) {
  try {
    if (ss) return ss.getUrl();
  } catch (e) {}
  return stripSheetGid(fallbackUrl || "");
}

function buildSheetUrlWithGid(ss, sheet) {
  if (!ss) return "";
  var baseUrl = ss.getUrl();
  if (sheet) {
    return baseUrl + "#gid=" + sheet.getSheetId();
  }
  return baseUrl;
}

function formatTempohFromIso(startIso, endIso) {
  if (!startIso || !endIso) return "";
  var sp = String(startIso).trim().split("-");
  var ep = String(endIso).trim().split("-");
  if (sp.length === 3 && ep.length === 3) {
    return sp[2] + "/" + sp[1] + "/" + sp[0] + " - " + ep[2] + "/" + ep[1] + "/" + ep[0];
  }
  return "";
}

function getMalayMonthShort_(monthIndex1Based) {
  var months = ["JAN", "FEB", "MAC", "APR", "MEI", "JUN", "JUL", "OGOS", "SEP", "OKT", "NOV", "DIS"];
  return months[monthIndex1Based - 1] || "DIS";
}

function formatFirstDateHeaderFromIso(startIso) {
  if (!startIso) return "";
  var sp = String(startIso).trim().split("-");
  if (sp.length === 3) {
    return parseInt(sp[2], 10) + " " + getMalayMonthShort_(parseInt(sp[1], 10));
  }
  return "";
}

function buildDateHeadersFromIsoRange(startIso, endIso) {
  if (!startIso || !endIso) return [];
  var sp = String(startIso).trim().split("-");
  var ep = String(endIso).trim().split("-");
  if (sp.length !== 3 || ep.length !== 3) return [];
  var start = new Date(Number(sp[0]), Number(sp[1]) - 1, Number(sp[2]));
  var end = new Date(Number(ep[0]), Number(ep[1]) - 1, Number(ep[2]));
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return [];
  var cols = [];
  var curr = new Date(start.getTime());
  var guard = 0;
  while (curr <= end && guard < 62) {
    cols.push(curr.getDate() + " " + getMalayMonthShort_(curr.getMonth() + 1));
    curr.setDate(curr.getDate() + 1);
    guard++;
  }
  return cols;
}

function isMismatchedPeriodSheetName(sheetName, expectedSheetName) {
  if (!sheetName || !expectedSheetName) return false;
  return sheetName.indexOf("TUGAS PPPU5 ") === 0 && sheetName !== expectedSheetName;
}

function headersContainDateMatch_(headers, firstDateHeader) {
  if (!firstDateHeader) return false;
  var targetNorm = formatDateHeader(firstDateHeader).toUpperCase();
  var targetCompact = targetNorm.replace(/\\s+/g, "");
  for (var i = 0; i < headers.length; i++) {
    var raw = headers[i];
    var hStr = Object.prototype.toString.call(raw) === "[object Date]" && !isNaN(raw.getTime())
      ? (raw.getDate() + " " + getMalayMonthShort_(raw.getMonth() + 1))
      : formatDateHeader(raw);
    var hUpper = String(hStr || "").replace(/\\s+/g, " ").trim().toUpperCase();
    if (hUpper === targetNorm || hUpper.replace(/\\s+/g, "") === targetCompact) {
      return true;
    }
  }
  return false;
}

function findTargetSheetForPeriod(ss, tempohTugasan, firstDateHeader, preferredUrl) {
  if (!ss) return null;
  var expectedSheetName = tempohTugasan ? ("TUGAS PPPU5 " + tempohTugasan) : "";
  if (expectedSheetName) {
    var namedSheet = ss.getSheetByName(expectedSheetName);
    if (namedSheet) {
      return namedSheet;
    }
  }
  var sheets = ss.getSheets();
  if (preferredUrl && preferredUrl.indexOf("gid=") !== -1) {
    var gidMatch = preferredUrl.match(/gid=(\\d+)/);
    if (gidMatch && gidMatch[1]) {
      var targetGid = Number(gidMatch[1]);
      for (var s = 0; s < sheets.length; s++) {
        var candidateName = sheets[s].getName();
        if (
          sheets[s].getSheetId() === targetGid &&
          !isSystemSheetName(candidateName) &&
          !isMismatchedPeriodSheetName(candidateName, expectedSheetName)
        ) {
          if (!firstDateHeader) {
            if (!expectedSheetName) return sheets[s];
            continue;
          }
          var existingHeaders = sheets[s].getRange(1, 1, 1, Math.max(1, sheets[s].getLastColumn())).getValues()[0];
          if (headersContainDateMatch_(existingHeaders, firstDateHeader)) {
            return sheets[s];
          }
        }
      }
    }
  }
  if (firstDateHeader) {
    for (var i = 0; i < sheets.length; i++) {
      var sName = sheets[i].getName();
      if (isSystemSheetName(sName) || isMismatchedPeriodSheetName(sName, expectedSheetName)) continue;
      var hdrs = sheets[i].getRange(1, 1, 1, Math.max(1, sheets[i].getLastColumn())).getValues()[0];
      if (headersContainDateMatch_(hdrs, firstDateHeader)) {
        return sheets[i];
      }
    }
  }
  try {
    var activeSheet = ss.getActiveSheet();
    if (
      activeSheet &&
      !isSystemSheetName(activeSheet.getName()) &&
      !isMismatchedPeriodSheetName(activeSheet.getName(), expectedSheetName)
    ) {
      if (!firstDateHeader) {
        if (!expectedSheetName) return activeSheet;
      } else {
        var actHdrs = activeSheet.getRange(1, 1, 1, Math.max(1, activeSheet.getLastColumn())).getValues()[0];
        if (headersContainDateMatch_(actHdrs, firstDateHeader)) {
          return activeSheet;
        }
      }
    }
  } catch (e) {}
  return null;
}

function getActiveSheetUrl(ss) {
  if (DEFAULT_SPREADSHEET_URL) {
    return DEFAULT_SPREADSHEET_URL;
  }
  try {
    var targetSs = ss || getTargetSpreadsheet();
    if (targetSs) {
      var baseUrl = targetSs.getUrl();
      var activeSheet = targetSs.getActiveSheet();
      if (activeSheet && !isSystemSheetName(activeSheet.getName())) {
        return baseUrl + "#gid=" + activeSheet.getSheetId();
      }
      return baseUrl;
    }
  } catch (e) {}
  return "";
}

function formatIsoDateCell(ss, val) {
  if (!val) return "";
  if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, ss.getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }
  return String(val).trim();
}

function formatDateHeader(dateStr) {
  if (dateStr === null || dateStr === undefined || dateStr === "") return "";
  if (Object.prototype.toString.call(dateStr) === "[object Date]" && !isNaN(dateStr.getTime())) {
    return dateStr.getDate() + " " + getMalayMonthShort_(dateStr.getMonth() + 1);
  }
  var clean = String(dateStr).trim();
  if (/^Date\\s*:/i.test(clean)) {
    clean = clean.replace(/^Date\\s*:\\s*/i, "").trim();
  }
  var compactMonthMatch = clean.match(/^(\\d{1,2})\\s*([A-Za-z]+)$/);
  if (compactMonthMatch) {
    return parseInt(compactMonthMatch[1], 10) + " " + compactMonthMatch[2].toUpperCase();
  }
  var datePart = clean.split(" ")[0];
  var parts = datePart.split("/");
  if (parts.length === 3) {
    var d = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    if (!isNaN(d) && !isNaN(m)) {
      return d + " " + getMalayMonthShort_(m);
    }
  }
  return clean;
}

function extractDriveFolderId(folderUrlOrId) {
  if (!folderUrlOrId) return "";
  var raw = String(folderUrlOrId).trim();
  if (!raw) return "";
  var foldersMatch = raw.match(/\\/folders\\/([a-zA-Z0-9-_]+)/);
  if (foldersMatch && foldersMatch[1]) return foldersMatch[1];
  var idParamMatch = raw.match(/[?&]id=([a-zA-Z0-9-_]+)/);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];
  if (/^[a-zA-Z0-9-_]{15,}$/.test(raw)) return raw;
  return "";
}

function validateDriveFolder(folderUrlOrId) {
  if (!folderUrlOrId || !String(folderUrlOrId).trim()) {
    return {
      valid: false,
      status: "missing",
      message: "Amaran: Pautan folder rujukan Google Drive belum ditetapkan di Admin Panel."
    };
  }
  var folderId = extractDriveFolderId(folderUrlOrId);
  if (!folderId) {
    return {
      valid: false,
      status: "invalid",
      message: "Amaran: Format pautan folder Google Drive tidak sah. Sila masukkan URL folder Drive yang betul."
    };
  }
  try {
    var folder = DriveApp.getFolderById(folderId);
    if (!folder || folder.isTrashed()) {
      return {
        valid: false,
        status: "missing",
        message: "Amaran: Folder rujukan Google Drive telah dipadam atau tiada di lokasi tersebut."
      };
    }
    return {
      valid: true,
      status: "ok",
      folderId: folderId,
      folderName: folder.getName(),
      folderUrl: folder.getUrl(),
      message: "Lokasi folder rujukan disahkan: '" + folder.getName() + "'."
    };
  } catch (err) {
    var errText = err ? err.toString() : "";
    if (errText.indexOf("You do not have permission") !== -1 || errText.indexOf("Required permissions") !== -1) {
      return {
        valid: false,
        status: "permission_error",
        message: "Ralat Kebenaran Google Drive (DriveApp): Skrip GAS belum diluluskan akses Drive. Buka Apps Script Editor -> pilih fungsi 'authorizeDriveAndSheets' -> klik Run & Allow permissions, kemudian buat New Deployment."
      };
    }
    return {
      valid: false,
      status: "error",
      message: "Amaran: Folder Google Drive tidak dijumpai atau tiada kebenaran akses (" + errText + ")."
    };
  }
}

function getOrCreatePeriodSubfolder(parentFolder, tempohTugasan) {
  var safeFolderName = String(tempohTugasan || "JADUAL")
    .replace(/[\\\\/:*?"<>|]/g, "-")
    .trim();
  var existing = parentFolder.getFoldersByName(safeFolderName);
  if (existing.hasNext()) {
    return existing.next();
  }
  return parentFolder.createFolder(safeFolderName);
}

function guessMimeTypeFromName(fileName, providedMime) {
  if (providedMime && providedMime !== "application/octet-stream") {
    return providedMime;
  }
  var lower = String(fileName || "").toLowerCase();
  if (lower.indexOf(".pdf") !== -1) return "application/pdf";
  if (lower.indexOf(".jpg") !== -1 || lower.indexOf(".jpeg") !== -1) return "image/jpeg";
  if (lower.indexOf(".png") !== -1) return "image/png";
  if (lower.indexOf(".docx") !== -1) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (lower.indexOf(".doc") !== -1) return "application/msword";
  return providedMime || "application/octet-stream";
}

function saveApprovalFileToDrive(folderUrlOrId, tempohTugasan, namaPemohon, fileObj) {
  var check = validateDriveFolder(folderUrlOrId);
  if (!check.valid) {
    return check;
  }
  try {
    var rootFolder = DriveApp.getFolderById(check.folderId);
    var targetFolder = rootFolder;
    try {
      targetFolder = getOrCreatePeriodSubfolder(rootFolder, tempohTugasan);
    } catch (subErr) {
      targetFolder = rootFolder;
    }
    var rawBase64 = String(fileObj.base64 || "").replace(/^data:[^;]+;base64,/, "").replace(/\\s+/g, "");
    var decodedBytes = Utilities.base64Decode(rawBase64);
    var safeApplicant = String(namaPemohon || "PEMOHON").replace(/[\\\\/:*?"<>|]/g, "_").trim();
    var finalName = safeApplicant + " - " + (fileObj.name || "Surat_Kelulusan");
    var resolvedMime = guessMimeTypeFromName(fileObj.name, fileObj.mimeType);
    var blob = Utilities.newBlob(decodedBytes, resolvedMime, finalName);
    var savedFile = targetFolder.createFile(blob);
    try {
      savedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {}
    return {
      valid: true,
      status: "ok",
      fileUrl: savedFile.getUrl(),
      fileName: savedFile.getName(),
      folderName: targetFolder.getName()
    };
  } catch (err) {
    var errText = err ? err.toString() : "";
    if (errText.indexOf("Required permissions") !== -1 || errText.indexOf("You do not have permission to call DriveApp") !== -1) {
      return {
        valid: false,
        status: "permission_error",
        message: "Ralat Skop OAuth Drive (https://www.googleapis.com/auth/drive): Skrip GAS hanya diluluskan baca sahaja (drive.readonly). Sila kemaskini Code.gs, jalankan fungsi 'authorizeDriveAndSheets' di Editor (Run -> Review permissions -> Allow), dan buat New Deployment."
      };
    }
    if (errText.indexOf("permission") !== -1 || errText.indexOf("Access denied") !== -1) {
      return {
        valid: false,
        status: "permission_error",
        message: "Amaran Kebenaran Tulis Drive: Akaun skrip tiada kebenaran Editor untuk memuat naik fail ke folder ini (" + errText + "). Pastikan pemilik folder memberi akses Editor kepada akaun Google Apps Script atau guna folder Drive milik anda sendiri."
      };
    }
    return {
      valid: false,
      status: "error",
      message: "Amaran: Gagal menyimpan fail Surat Kelulusan ke Google Drive (" + errText + ")."
    };
  }
}

function normalizeVersionText(val) {
  var trimmed = (val !== undefined && val !== null) ? String(val).trim() : "";
  if (!trimmed) return "3.0";
  if (/^\\d+$/.test(trimmed)) return trimmed + ".0";
  return trimmed;
}

function readSettingsFromSheet() {
  var ss = getTargetSpreadsheet();
  var activeUrl = getActiveSheetUrl(ss);
  var activeSsId = ss ? ss.getId() : "";
  var configSheet = ss ? ss.getSheetByName("SETTINGS") : null;
  if (configSheet && configSheet.getLastRow() >= 2) {
    var maxCols = Math.max(19, configSheet.getLastColumn());
    var settingsRange = configSheet.getRange(2, 1, 1, maxCols);
    var vals = settingsRange.getValues()[0];
    var displayVals = settingsRange.getDisplayValues()[0];
    var savedRecordUrl = vals[6] ? String(vals[6]).trim() : "";
    var savedSheetId = extractSpreadsheetId(savedRecordUrl);
    // Kesan jika Google Sheet ini baru disalin (Make a copy) ke akaun / fail baharu
    var isCopiedToNewSheet = Boolean(activeSsId && savedSheetId && savedSheetId !== activeSsId);

    var rawNotify = vals[10];
    var notifyEnabled = rawNotify === "" || rawNotify === undefined || rawNotify === null
      ? true
      : (rawNotify === true || String(rawNotify).toUpperCase() === "TRUE");

    var rawAdminSheetPopup = vals[18];
    var adminSheetPopupEnabled = rawAdminSheetPopup === "" || rawAdminSheetPopup === undefined || rawAdminSheetPopup === null
      ? true
      : (rawAdminSheetPopup === true || String(rawAdminSheetPopup).toUpperCase() === "TRUE");

    var startDateIso = formatIsoDateCell(ss, vals[0]);
    var endDateIso = formatIsoDateCell(ss, vals[1]);
    var activeTempoh = formatTempohFromIso(startDateIso, endDateIso);
    var firstHdr = formatFirstDateHeaderFromIso(startDateIso);
    var periodTargetSheet = findTargetSheetForPeriod(ss, activeTempoh, firstHdr, savedRecordUrl);
    var periodSheetUrl = periodTargetSheet ? buildSheetUrlWithGid(ss, periodTargetSheet) : "";
    var cleanBaseUrl = getSpreadsheetBaseUrl(ss, savedRecordUrl);

    var resolvedSheetUrl = periodSheetUrl || (
      activeTempoh
        ? (isCopiedToNewSheet ? cleanBaseUrl : (stripSheetGid(savedRecordUrl) || cleanBaseUrl))
        : (isCopiedToNewSheet ? activeUrl : (savedRecordUrl || activeUrl))
    );
    var resolvedFolderUrl = isCopiedToNewSheet
      ? DEFAULT_APPROVAL_FOLDER_URL
      : ((vals[9] ? String(vals[9]).trim() : "") || DEFAULT_APPROVAL_FOLDER_URL);

    var savedTajuk1 = String(displayVals[11] || vals[11] || "").trim() || "Unit PRPA HTAR";
    var savedFooterText = String(displayVals[12] || vals[12] || "").trim() || "Hak Cipta Terpelihara © 2026";
    var savedAppVersion = normalizeVersionText(displayVals[13] || vals[13]);
    var savedEditionName = String(displayVals[14] || vals[14] || "").trim() || "Edisi Terkini Dis 2026";
    var savedVersionUpdatedAt = String(displayVals[15] || vals[15] || "").trim() || "Disember 2026";
    var savedSecondaryUrl = String(displayVals[16] || vals[16] || DEFAULT_SECONDARY_SPREADSHEET_URL || "").trim();
    var savedSecondarySheetName = String(displayVals[17] || vals[17] || DEFAULT_SECONDARY_SHEET_NAME || "").trim();

    return {
      startDate: startDateIso,
      endDate: endDateIso,
      closingDate: formatIsoDateCell(ss, vals[2]),
      forceStatus: String(displayVals[3] || vals[3] || "AUTO").trim() || "AUTO",
      svName: String(displayVals[4] || vals[4] || "En. Ravi").trim() || "En. Ravi",
      spreadsheetUrl: resolvedSheetUrl,
      recordSpreadsheetUrl: resolvedSheetUrl,
      logoUrl: String(displayVals[7] || vals[7] || DEFAULT_BANNER_LOGO_URL).trim() || DEFAULT_BANNER_LOGO_URL,
      approvalFolderUrl: resolvedFolderUrl,
      enableSaveNotification: notifyEnabled,
      tajuk1: savedTajuk1,
      footerText: savedFooterText,
      appVersion: savedAppVersion,
      editionName: savedEditionName,
      versionUpdatedAt: savedVersionUpdatedAt,
      secondarySpreadsheetUrl: savedSecondaryUrl,
      secondarySheetName: savedSecondarySheetName,
      enableAdminSheetChangePopup: adminSheetPopupEnabled
    };
  }
  return null;
}

// ============================================================================
// DATABASE HELAIAN 'ROSTER NAMA' (Email, Nama, No Telefon)
// ============================================================================

function findStaffDirectorySheet(ss, customUrlOrGid) {
  if (!ss) return null;
  var targetGid = 0;
  if (customUrlOrGid !== undefined && customUrlOrGid !== null && customUrlOrGid !== "") {
    if (typeof customUrlOrGid === "number") {
      targetGid = customUrlOrGid;
    } else {
      var gidMatch = String(customUrlOrGid).match(/gid=(\\d+)/);
      if (gidMatch && gidMatch[1]) {
        targetGid = Number(gidMatch[1]);
      } else if (/^\\d+$/.test(String(customUrlOrGid).trim())) {
        targetGid = Number(String(customUrlOrGid).trim());
      }
    }
  }
  if (!targetGid && typeof DEFAULT_STAFF_DIRECTORY_GID === "number") {
    targetGid = DEFAULT_STAFF_DIRECTORY_GID;
  }

  var allSheets = ss.getSheets();
  if (targetGid) {
    for (var g = 0; g < allSheets.length; g++) {
      if (allSheets[g].getSheetId() === targetGid) {
        return allSheets[g];
      }
    }
  }

  var candidates = [
    STAFF_DIRECTORY_SHEET_NAME,
    "ROSTER NAMA",
    "ROSTER_NAMA"
  ];
  for (var i = 0; i < candidates.length; i++) {
    var exact = ss.getSheetByName(candidates[i]);
    if (exact) return exact;
  }
  var normalizedTargets = candidates.map(function(c) {
    return c.replace(/\\s+/g, " ").trim().toUpperCase();
  });
  for (var j = 0; j < allSheets.length; j++) {
    var sName = String(allSheets[j].getName() || "").replace(/\\s+/g, " ").trim().toUpperCase();
    if (normalizedTargets.indexOf(sName) !== -1) {
      return allSheets[j];
    }
  }
  return null;
}

function resolveStaffDirectorySpreadsheet_(fallbackUrl) {
  var urlToUse = fallbackUrl || DEFAULT_STAFF_DIRECTORY_URL || "";
  var ss = getTargetSpreadsheet(urlToUse);
  var fbId = extractSpreadsheetId(urlToUse);
  if (fbId && (!ss || ss.getId() !== fbId)) {
    var existingDir = ss ? findStaffDirectorySheet(ss, urlToUse) : null;
    if (!existingDir || existingDir.getLastRow() < 2) {
      try {
        var fbSs = SpreadsheetApp.openById(fbId);
        if (fbSs) return fbSs;
      } catch (err) {}
    }
  }
  return ss;
}

function getOrCreateStaffDirectorySheet(ss) {
  var sheet = findStaffDirectorySheet(ss);
  if (!sheet) {
    sheet = ss.insertSheet(STAFF_DIRECTORY_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    var headers = ["UNIQ ID", "Email", "Nama", "No Telefon"];
    sheet.getRange(1, 1, 1, headers.length).setNumberFormat("@");
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight("bold")
      .setBackground("#0288d1")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    sheet.setFrozenRows(1);
    sheet.getRange("A:A").setNumberFormat("@");
    sheet.getRange("D:D").setNumberFormat("@");
  } else {
    ensureUniqIdColumnInRosterSheet_(sheet);
  }
  return sheet;
}

function findAnyHeaderIndex(normalizedHeaders, targetNames, fallbackIndex) {
  for (var t = 0; t < targetNames.length; t++) {
    var targetUpper = String(targetNames[t]).replace(/\\s+/g, " ").trim().toUpperCase();
    for (var i = 0; i < normalizedHeaders.length; i++) {
      if (normalizedHeaders[i].toUpperCase() === targetUpper) {
        return i;
      }
    }
  }
  return fallbackIndex;
}

function getStaffDirectoryColumnIndexes(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var norm = headers.map(function(h) {
    return String(h || "").replace(/\\s+/g, " ").trim();
  });
  return {
    uniqIdCol: findAnyHeaderIndex(norm, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1),
    noIdCol: findAnyHeaderIndex(norm, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID", "ID"], -1),
    emailCol: findAnyHeaderIndex(norm, ["Email", "Email Address", "Emel", "Alamat Emel"], -1),
    nameCol: findAnyHeaderIndex(norm, ["Nama", "Nama Penuh", "Nama Pemohon", "Nama PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1),
    phoneCol: findAnyHeaderIndex(norm, ["No Telefon", "No. Telefon", "No Telefon Bimbit", "Telefon", "No Tel"], -1)
  };
}

function ensureUniqIdColumnInRosterSheet_(sheet) {
  if (!sheet || sheet.getLastRow() === 0) return -1;
  var cols = getStaffDirectoryColumnIndexes(sheet);
  var uniqColIdx = cols.uniqIdCol;
  var lastCol = Math.max(1, sheet.getLastColumn());

  if (uniqColIdx === -1) {
    uniqColIdx = lastCol;
    var newColNum = uniqColIdx + 1;
    sheet.getRange(1, newColNum)
      .setNumberFormat("@")
      .setValue("UNIQ ID")
      .setFontWeight("bold")
      .setBackground("#0288d1")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    sheet.getRange(1, newColNum, Math.max(2, sheet.getMaxRows()), 1).setNumberFormat("@");
  }

  var lastRow = sheet.getLastRow();
  if (lastRow >= 2 && cols.nameCol >= 0) {
    var readCols = Math.max(lastCol, uniqColIdx + 1);
    var rows = sheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
    var uniqOut = [];
    var changed = false;
    var seq = 1;
    for (var i = 0; i < rows.length; i++) {
      var rName = cols.nameCol >= 0 && cols.nameCol < readCols ? String(rows[i][cols.nameCol] || "").trim() : "";
      var currUniq = String(rows[i][uniqColIdx] || "").trim().toUpperCase();
      if (!rName) {
        uniqOut.push([currUniq]);
        continue;
      }
      if (!currUniq) {
        var rawNo = cols.noIdCol >= 0 && cols.noIdCol < readCols ? String(rows[i][cols.noIdCol] || "").trim() : "";
        currUniq = "PPP00" + (rawNo !== "" ? rawNo : String(seq));
        changed = true;
      }
      uniqOut.push([currUniq]);
      seq++;
    }
    if (changed) {
      var uRange = sheet.getRange(2, uniqColIdx + 1, uniqOut.length, 1);
      uRange.setNumberFormat("@");
      uRange.setValues(uniqOut);
    }
  }
  return uniqColIdx;
}

function readStaffDirectoryData(ss) {
  var directory = {};
  var recordsByName = {};
  var recordsByEmail = {};
  var staffList = [];
  if (!ss) {
    return { directory: directory, recordsByName: recordsByName, recordsByEmail: recordsByEmail, staffList: staffList, sheet: null };
  }
  var sheet = findStaffDirectorySheet(ss);
  if (!sheet || sheet.getLastRow() < 2) {
    return { directory: directory, recordsByName: recordsByName, recordsByEmail: recordsByEmail, staffList: staffList, sheet: sheet };
  }
  ensureUniqIdColumnInRosterSheet_(sheet);
  var cols = getStaffDirectoryColumnIndexes(sheet);
  if (cols.nameCol < 0) {
    return { directory: directory, recordsByName: recordsByName, recordsByEmail: recordsByEmail, staffList: staffList, sheet: sheet };
  }
  var numCols = Math.max(
    1,
    sheet.getLastColumn(),
    cols.nameCol + 1,
    cols.noIdCol >= 0 ? cols.noIdCol + 1 : 0,
    cols.emailCol >= 0 ? cols.emailCol + 1 : 0,
    cols.phoneCol >= 0 ? cols.phoneCol + 1 : 0,
    cols.uniqIdCol >= 0 ? cols.uniqIdCol + 1 : 0
  );
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, numCols).getDisplayValues();
  var sortableEntries = [];
  for (var i = 0; i < rows.length; i++) {
    var rowUniq = cols.uniqIdCol >= 0 ? String(rows[i][cols.uniqIdCol] || "").trim().toUpperCase() : "";
    var rowBil = cols.noIdCol >= 0 ? String(rows[i][cols.noIdCol] || "").trim() : "";
    var rowEmail = cols.emailCol >= 0 ? String(rows[i][cols.emailCol] || "").trim().toLowerCase() : "";
    var rowName = String(rows[i][cols.nameCol] || "").replace(/\\s+/g, " ").trim().toUpperCase();
    var rowPhone = cols.phoneCol >= 0 ? String(rows[i][cols.phoneCol] || "").trim() : "";
    var entry = { uniqId: rowUniq, bil: rowBil, email: rowEmail, nama: rowName, noTelefon: rowPhone };
    if (rowName) {
      if (!recordsByName[rowName]) {
        sortableEntries.push(entry);
      }
      recordsByName[rowName] = entry;
      if (rowPhone) {
        directory[rowName] = rowPhone;
      }
    }
    if (rowEmail) {
      recordsByEmail[rowEmail] = entry;
    }
  }
  sortableEntries.sort(function(a, b) {
    return compareByUniqBilName_(a.uniqId, b.uniqId, a.bil, b.bil, a.nama, b.nama);
  });
  for (var s = 0; s < sortableEntries.length; s++) {
    staffList.push(sortableEntries[s].nama);
  }
  return { directory: directory, recordsByName: recordsByName, recordsByEmail: recordsByEmail, staffList: staffList };
}

function upsertStaffDirectoryPPPU5(ss, email, namaPemohon, noTelefon, firstResponseOnly) {
  var cleanEmail = String(email || "").trim().toLowerCase();
  var cleanName = String(namaPemohon || "").replace(/\\s+/g, " ").trim().toUpperCase();
  var cleanPhone = String(noTelefon || "").trim();

  if (!ss || (!cleanName && !cleanEmail)) {
    return {
      status: "error",
      saved: false,
      message: "Email atau Nama diperlukan untuk disimpan ke ROSTER NAMA."
    };
  }

  var sheet = getOrCreateStaffDirectorySheet(ss);
  var cols = getStaffDirectoryColumnIndexes(sheet);

  if (cols.nameCol === -1) {
    var newNameCol = sheet.getLastColumn() + 1;
    sheet.getRange(1, newNameCol).setValue("Nama").setFontWeight("bold").setBackground("#0288d1").setFontColor("#ffffff").setHorizontalAlignment("center");
    cols.nameCol = newNameCol - 1;
  }
  if (cols.emailCol === -1) {
    var newEmailCol = sheet.getLastColumn() + 1;
    sheet.getRange(1, newEmailCol).setValue("Email").setFontWeight("bold").setBackground("#0288d1").setFontColor("#ffffff").setHorizontalAlignment("center");
    cols.emailCol = newEmailCol - 1;
  }
  if (cols.phoneCol === -1) {
    var newPhoneCol = sheet.getLastColumn() + 1;
    sheet.getRange(1, newPhoneCol).setValue("No Telefon").setFontWeight("bold").setBackground("#0288d1").setFontColor("#ffffff").setHorizontalAlignment("center");
    sheet.getRange(1, newPhoneCol, Math.max(2, sheet.getMaxRows()), 1).setNumberFormat("@");
    cols.phoneCol = newPhoneCol - 1;
  }
  if (cols.uniqIdCol === -1) {
    cols.uniqIdCol = ensureUniqIdColumnInRosterSheet_(sheet);
  }

  var emailColNum = cols.emailCol + 1;
  var nameColNum = cols.nameCol + 1;
  var phoneColNum = cols.phoneCol + 1;
  var uniqColNum = cols.uniqIdCol + 1;
  var lastRow = sheet.getLastRow();
  var existingRow = -1;

  if (lastRow >= 2) {
    var numCols = Math.max(1, sheet.getLastColumn(), emailColNum, nameColNum, phoneColNum, uniqColNum);
    var values = sheet.getRange(2, 1, lastRow - 1, numCols).getDisplayValues();
    for (var i = 0; i < values.length; i++) {
      var candName = String(values[i][cols.nameCol] || "").replace(/\\s+/g, " ").trim().toUpperCase();
      var candEmail = String(values[i][cols.emailCol] || "").trim().toLowerCase();
      if ((cleanName && candName === cleanName) || (!cleanName && cleanEmail && candEmail === cleanEmail)) {
        existingRow = i + 2;
        break;
      }
    }
  }

  var isFirstTimeSave = existingRow === -1;
  if (isFirstTimeSave) {
    var targetRow = lastRow >= 1 ? lastRow + 1 : 2;
    var totalCols = Math.max(sheet.getLastColumn(), emailColNum, nameColNum, phoneColNum, uniqColNum);
    var rowData = createEmptyArray_(totalCols);
    rowData[cols.emailCol] = cleanEmail;
    rowData[cols.nameCol] = cleanName;
    rowData[cols.phoneCol] = cleanPhone;
    rowData[cols.uniqIdCol] = "PPP00" + String(Math.max(1, targetRow - 1));
    sheet.getRange(targetRow, uniqColNum).setNumberFormat("@");
    sheet.getRange(targetRow, phoneColNum).setNumberFormat("@");
    sheet.getRange(targetRow, 1, 1, rowData.length).setValues([rowData]);
  } else {
    var existingEmail = String(sheet.getRange(existingRow, emailColNum).getDisplayValue() || "").trim();
    var existingPhone = String(sheet.getRange(existingRow, phoneColNum).getDisplayValue() || "").trim();

    if (firstResponseOnly) {
      if (!existingEmail && cleanEmail) {
        sheet.getRange(existingRow, emailColNum).setValue(cleanEmail);
      }
      if (cleanPhone && cleanPhone !== existingPhone) {
        sheet.getRange(existingRow, phoneColNum).setNumberFormat("@");
        sheet.getRange(existingRow, phoneColNum).setValue(cleanPhone);
      }
    } else {
      if (cleanEmail) {
        sheet.getRange(existingRow, emailColNum).setValue(cleanEmail);
      }
      if (cleanPhone) {
        sheet.getRange(existingRow, phoneColNum).setNumberFormat("@");
        sheet.getRange(existingRow, phoneColNum).setValue(cleanPhone);
      }
    }
  }

  return {
    status: "ok",
    saved: true,
    isFirstTimeSave: isFirstTimeSave,
    email: cleanEmail,
    namaPemohon: cleanName,
    noTelefon: cleanPhone,
    sheetName: sheet.getName(),
    sheetUrl: buildSheetUrlWithGid(ss, sheet),
    message: isFirstTimeSave
      ? "Respon pertama (Email, Nama, No Telefon) berjaya auto-simpan ke helaian '" + sheet.getName() + "'."
      : "Rekod dalam helaian '" + sheet.getName() + "' berjaya dikemaskini."
  };
}

// ============================================================================
// FUNGSI PELAYAN (Dipanggil oleh google.script.run & API doGet/doPost)
// ============================================================================

function gasGetStaffDirectory(fallbackUrl) {
  try {
    var ss = resolveStaffDirectorySpreadsheet_(fallbackUrl || "");
    var sheet = getOrCreateStaffDirectorySheet(ss);
    var parsed = readStaffDirectoryData(ss);
    var totalRecords = parsed.staffList.length;
    return {
      status: "ok",
      sheetExists: Boolean(sheet),
      totalRecords: totalRecords,
      staffList: parsed.staffList,
      directory: parsed.directory,
      recordsByName: parsed.recordsByName,
      recordsByEmail: parsed.recordsByEmail,
      sheetName: sheet ? sheet.getName() : STAFF_DIRECTORY_SHEET_NAME,
      sheetUrl: buildSheetUrlWithGid(ss, sheet)
    };
  } catch (err) {
    return {
      status: "error",
      sheetExists: false,
      totalRecords: 0,
      staffList: [],
      directory: {},
      recordsByName: {},
      recordsByEmail: {},
      message: err ? err.toString() : "Gagal membaca ROSTER NAMA."
    };
  }
}

function gasLookupStaffPhone(namaPemohon, fallbackUrl, email) {
  try {
    var cleanName = String(namaPemohon || "").replace(/\\s+/g, " ").trim().toUpperCase();
    var cleanEmail = String(email || "").trim().toLowerCase();
    var ss = resolveStaffDirectorySpreadsheet_(fallbackUrl || "");
    getOrCreateStaffDirectorySheet(ss);
    var parsed = readStaffDirectoryData(ss);
    var entry = (cleanName && parsed.recordsByName[cleanName]) || (cleanEmail && parsed.recordsByEmail[cleanEmail]) || null;
    var foundPhone = entry && entry.noTelefon ? entry.noTelefon : "";
    var foundEmail = entry && entry.email ? entry.email : "";
    var foundName = entry && entry.nama ? entry.nama : cleanName;
    return {
      status: "ok",
      found: Boolean(foundPhone),
      email: foundEmail,
      namaPemohon: foundName,
      noTelefon: foundPhone
    };
  } catch (err) {
    return {
      status: "error",
      found: false,
      email: "",
      noTelefon: "",
      message: err ? err.toString() : "Gagal menyemak ROSTER NAMA."
    };
  }
}

function gasSaveStaffPhone(data) {
  try {
    var payload = data || {};
    var cleanEmail = String(payload.email || "").trim().toLowerCase();
    var cleanName = String(payload.namaPemohon || "").replace(/\\s+/g, " ").trim().toUpperCase();
    var cleanPhone = String(payload.noTelefon || "").trim();
    var phoneDigits = cleanPhone.replace(/\\D/g, "");
    if (!cleanName) {
      return { status: "error", message: "Sila pilih nama pemohon terlebih dahulu." };
    }
    if (phoneDigits.length < 9) {
      return { status: "error", message: "No. Telefon Bimbit tidak lengkap (minimum 9 digit)." };
    }
    var ss = getTargetSpreadsheet(payload.recordSpreadsheetUrl || "");
    var primaryRes = upsertStaffDirectoryPPPU5(ss, cleanEmail, cleanName, cleanPhone, false);

    // Segerak juga ke Google Sheet Kedua jika dikonfigurasi
    try {
      var savedCfg = readSettingsFromSheet();
      var secUrl = String(payload.secondarySpreadsheetUrl || (savedCfg && savedCfg.secondarySpreadsheetUrl) || DEFAULT_SECONDARY_SPREADSHEET_URL || "").trim();
      if (secUrl) {
        var secId = extractSpreadsheetId(secUrl);
        if (secId && (!ss || ss.getId() !== secId)) {
          var ss2 = SpreadsheetApp.openById(secId);
          upsertStaffDirectoryPPPU5(ss2, cleanEmail, cleanName, cleanPhone, false);
        }
      }
    } catch (secDirErr) {}

    if (primaryRes && primaryRes.status === "ok") {
      recordSheetDataUpdateEvent_(
        STAFF_DIRECTORY_SHEET_NAME,
        "",
        "Maklumat telefon staf '" + cleanName + "' dikemaskini (" + cleanPhone + ").",
        "Direktori Staf"
      );
    }

    return primaryRes;
  } catch (err) {
    return {
      status: "error",
      message: err ? err.toString() : "Gagal menyimpan data ke ROSTER NAMA."
    };
  }
}

function gasGetTargetSheetUrl(tempohTugasan, firstDateHeader, fallbackUrl) {
  try {
    var ss = getTargetSpreadsheet(fallbackUrl);
    var targetSheet = findTargetSheetForPeriod(ss, tempohTugasan || "", firstDateHeader || "", fallbackUrl || "");
    var resolvedUrl = targetSheet
      ? buildSheetUrlWithGid(ss, targetSheet)
      : (tempohTugasan ? getSpreadsheetBaseUrl(ss, fallbackUrl) : getActiveSheetUrl(ss));
    return {
      status: "ok",
      sheetUrl: resolvedUrl,
      sheetName: targetSheet ? targetSheet.getName() : "",
      sheetMatched: Boolean(targetSheet)
    };
  } catch (err) {
    return {
      status: "error",
      sheetUrl: stripSheetGid(fallbackUrl || ""),
      sheetName: "",
      sheetMatched: false,
      message: err ? err.toString() : ""
    };
  }
}

function gasGetConfig() {
  var serviceUrl = DEFAULT_GAS_WEB_APP_URL;
  try {
    serviceUrl = ScriptApp.getService().getUrl() || DEFAULT_GAS_WEB_APP_URL;
  } catch (urlErr) {}

  try {
    var cfg = readSettingsFromSheet();
    if (cfg) {
      cfg.gasWebAppUrl = serviceUrl;
      cfg.status = "ok";
      return cfg;
    }
  } catch (err) {}

  var activeUrl = "";
  try {
    activeUrl = getActiveSheetUrl(getTargetSpreadsheet());
  } catch (ssErr) {}

  return {
    status: "ok",
    recordSpreadsheetUrl: activeUrl,
    logoUrl: DEFAULT_BANNER_LOGO_URL,
    approvalFolderUrl: DEFAULT_APPROVAL_FOLDER_URL,
    enableSaveNotification: true,
    gasWebAppUrl: serviceUrl,
    tajuk1: "Unit PRPA HTAR",
    footerText: "Hak Cipta Terpelihara © 2026",
    appVersion: "3.0",
    editionName: "Edisi Terkini Dis 2026",
    versionUpdatedAt: "Disember 2026",
    secondarySpreadsheetUrl: DEFAULT_SECONDARY_SPREADSHEET_URL,
    secondarySheetName: DEFAULT_SECONDARY_SHEET_NAME,
    enableAdminSheetChangePopup: true
  };
}

function gasCheckDriveFolder(folderUrl) {
  var folderUrlParam = folderUrl || "";
  if (!folderUrlParam) {
    try {
      var savedCfg = readSettingsFromSheet();
      if (savedCfg && savedCfg.approvalFolderUrl) {
        folderUrlParam = savedCfg.approvalFolderUrl;
      }
    } catch (cfgErr) {}
  }
  if (!folderUrlParam) {
    folderUrlParam = DEFAULT_APPROVAL_FOLDER_URL;
  }
  var folderCheck = validateDriveFolder(folderUrlParam);
  folderCheck.supportsDriveWriteTest = true;
  return folderCheck;
}

function gasTestDriveWrite(folderUrl) {
  var testFolderUrl = folderUrl || DEFAULT_APPROVAL_FOLDER_URL;
  var folderCheckRes = validateDriveFolder(testFolderUrl);
  if (!folderCheckRes.valid) {
    return folderCheckRes;
  }
  try {
    var testRoot = DriveApp.getFolderById(folderCheckRes.folderId);
    var testBlob = Utilities.newBlob("Ujian kebenaran muat naik sistem PPP U5", "text/plain", "_ujian_muat_naik_pppu5.txt");
    var testFile = testRoot.createFile(testBlob);
    testFile.setTrashed(true);
    return {
      valid: true,
      status: "ok",
      folderName: testRoot.getName(),
      message: "Berjaya! Folder '" + testRoot.getName() + "' disahkan boleh dibaca dan ditulis untuk muat naik fail responden."
    };
  } catch (writeErr) {
    var writeErrText = writeErr ? writeErr.toString() : "";
    if (writeErrText.indexOf("Required permissions") !== -1 || writeErrText.indexOf("You do not have permission to call DriveApp") !== -1) {
      return {
        valid: false,
        status: "permission_error",
        message: "Ralat Skop OAuth Drive (https://www.googleapis.com/auth/drive): Skrip GAS hanya mempunyai kebenaran baca sahaja. Di Apps Script Editor, pilih fungsi 'authorizeDriveAndSheets' -> klik Run & Allow permissions, kemudian buat New Deployment."
      };
    }
    return {
      valid: false,
      status: "permission_error",
      message: "Amaran: Folder '" + folderCheckRes.folderName + "' boleh dibaca tetapi TIADA kebenaran muat naik/tulis (" + writeErrText + "). Sila tukar kebenaran folder kepada Editor atau guna folder Google Drive milik anda sendiri."
    };
  }
}

function resolveTargetSpreadsheetForPeriod_(primarySs, recordUrl) {
  var customId = extractSpreadsheetId(recordUrl || "");
  if (customId && (!primarySs || primarySs.getId() !== customId)) {
    try {
      var customSs = SpreadsheetApp.openById(customId);
      if (customSs) return customSs;
    } catch (err) {}
  }
  return primarySs;
}

function gasSaveConfig(configData) {
  try {
    var c = configData || {};
    var configSs = getTargetSpreadsheet(c.recordSpreadsheetUrl || "");
    var configSheet = configSs.getSheetByName("SETTINGS");
    if (!configSheet) {
      configSheet = configSs.insertSheet("SETTINGS");
    }
    var headerRange = configSheet.getRange(1, 1, 1, 19);
    headerRange.setValues([[
      "startDate", "endDate", "closingDate", "forceStatus",
      "svName", "spreadsheetUrl", "recordSpreadsheetUrl", "logoUrl", "updatedAt",
      "approvalFolderUrl", "enableSaveNotification",
      "tajuk1", "footerText", "appVersion", "editionName", "versionUpdatedAt",
      "secondarySpreadsheetUrl", "secondarySheetName", "enableAdminSheetChangePopup"
    ]]);
    headerRange
      .setFontWeight("bold")
      .setBackground("#0288d1")
      .setFontColor("#ffffff");
    configSheet.setFrozenRows(1);

    var targetPeriodSs = resolveTargetSpreadsheetForPeriod_(configSs, c.recordSpreadsheetUrl || "");
    var baseUrl = getSpreadsheetBaseUrl(targetPeriodSs, c.recordSpreadsheetUrl || "");
    var savedFolderUrl = c.approvalFolderUrl ? String(c.approvalFolderUrl).trim() : "";
    var activeTempoh = formatTempohFromIso(c.startDate || "", c.endDate || "");
    var firstHdr = formatFirstDateHeaderFromIso(c.startDate || "");
    var nextForceStatus = String(c.forceStatus || "AUTO").trim().toUpperCase() || "AUTO";
    var closingIso = String(c.closingDate || "").trim();
    var todayIso = Utilities.formatDate(new Date(), targetPeriodSs.getSpreadsheetTimeZone(), "yyyy-MM-dd");
    var isFormActive = nextForceStatus === "OPEN" || (nextForceStatus === "AUTO" && (!closingIso || todayIso <= closingIso));

    var nextTajuk1 = String(c.tajuk1 !== undefined && c.tajuk1 !== null ? c.tajuk1 : "").trim() || "Unit PRPA HTAR";
    var nextFooterText = String(c.footerText !== undefined && c.footerText !== null ? c.footerText : "").trim() || "Hak Cipta Terpelihara © 2026";
    var nextAppVersion = normalizeVersionText(c.appVersion);
    var nextEditionName = String(c.editionName !== undefined && c.editionName !== null ? c.editionName : "").trim() || "Edisi Terkini Dis 2026";
    var nextVersionUpdatedAt = String(c.versionUpdatedAt !== undefined && c.versionUpdatedAt !== null ? c.versionUpdatedAt : "").trim() || "Disember 2026";
    var nextSecondaryUrl = String(c.secondarySpreadsheetUrl !== undefined && c.secondarySpreadsheetUrl !== null ? c.secondarySpreadsheetUrl : DEFAULT_SECONDARY_SPREADSHEET_URL).trim();
    var nextSecondarySheetName = String(c.secondarySheetName !== undefined && c.secondarySheetName !== null ? c.secondarySheetName : DEFAULT_SECONDARY_SHEET_NAME).trim();
    var nextAdminPopup = c.enableAdminSheetChangePopup !== false;

    var periodSheet = null;
    var sheetCreated = false;
    var sheetCreateError = "";
    var expectedSheetName = activeTempoh ? ("TUGAS PPPU5 " + activeTempoh) : "";
    var autoDateCols = buildDateHeadersFromIsoRange(c.startDate || "", c.endDate || "");

    if (expectedSheetName) {
      periodSheet = findSheetCaseInsensitive_(targetPeriodSs, expectedSheetName);
    }
    if (!periodSheet && !isFormActive) {
      periodSheet = findTargetSheetForPeriod(targetPeriodSs, activeTempoh, firstHdr, c.recordSpreadsheetUrl || "");
    }

    if (isFormActive && activeTempoh && autoDateCols.length > 0) {
      if (!periodSheet || periodSheet.getLastRow() === 0) {
        try {
          var existedBefore = Boolean(periodSheet);
          periodSheet = autoCreateTempohSheet(targetPeriodSs, activeTempoh, autoDateCols);
          if (!existedBefore || periodSheet.getLastRow() >= 1) {
            sheetCreated = true;
          }
        } catch (createErr) {
          sheetCreateError = createErr ? createErr.toString() : "Gagal mencipta helaian interval.";
        }
      } else {
        try {
          normalizeTargetSheetDateHeaders_(periodSheet);
          ensureUniqIdColumnInTargetSheet_(periodSheet, targetPeriodSs);
        } catch (normErr) {}
      }

      if (nextSecondaryUrl || nextSecondarySheetName) {
        try {
          var ss2 = targetPeriodSs;
          if (nextSecondaryUrl) {
            var secId = extractSpreadsheetId(nextSecondaryUrl);
            if (secId) ss2 = SpreadsheetApp.openById(secId);
          }
          var secSheet = getOrCreateNamedOrPeriodSheet_(ss2, nextSecondaryUrl, activeTempoh, autoDateCols, nextSecondarySheetName);
          if (secSheet && secSheet.getLastRow() >= 1) {
            normalizeTargetSheetDateHeaders_(secSheet);
            ensureUniqIdColumnInTargetSheet_(secSheet, ss2);
          }
        } catch (secCreateErr) {}
      }
    }

    if (sheetCreated && periodSheet) {
      recordSheetDataUpdateEvent_(
        periodSheet.getName(),
        "",
        "Helaian sasaran '" + periodSheet.getName() + "' dicipta secara automatik apabila borang diaktifkan.",
        "Tetapan Admin"
      );
    }

    var resolvedRecordUrl = periodSheet
      ? buildSheetUrlWithGid(targetPeriodSs, periodSheet)
      : (stripSheetGid(c.recordSpreadsheetUrl || "") || baseUrl);

    // Format lajur tarikh dan tetapan versi sebagai teks (@) supaya '3.0' tidak bertukar menjadi nombor '3'
    configSheet.getRange(2, 1, 1, 3).setNumberFormat("@");
    configSheet.getRange(2, 12, 1, 7).setNumberFormat("@");

    configSheet.getRange(2, 1, 1, 19).setValues([[
      String(c.startDate || "").trim(),
      String(c.endDate || "").trim(),
      closingIso,
      nextForceStatus,
      String(c.svName || "").trim(),
      stripSheetGid(c.spreadsheetUrl || "") || resolvedRecordUrl,
      resolvedRecordUrl,
      String(c.logoUrl || DEFAULT_BANNER_LOGO_URL).trim(),
      new Date(),
      savedFolderUrl,
      c.enableSaveNotification !== false,
      nextTajuk1,
      nextFooterText,
      nextAppVersion,
      nextEditionName,
      nextVersionUpdatedAt,
      nextSecondaryUrl,
      nextSecondarySheetName,
      nextAdminPopup
    ]]);
    return {
      status: "config_saved",
      notifyUser: c.enableSaveNotification !== false,
      recordSpreadsheetUrl: resolvedRecordUrl || baseUrl,
      sheetName: periodSheet ? periodSheet.getName() : "",
      sheetMatched: Boolean(periodSheet),
      sheetCreated: sheetCreated,
      sheetCreateError: sheetCreateError,
      formActive: isFormActive,
      approvalFolderUrl: savedFolderUrl || DEFAULT_APPROVAL_FOLDER_URL,
      tajuk1: nextTajuk1,
      footerText: nextFooterText,
      appVersion: nextAppVersion,
      editionName: nextEditionName,
      versionUpdatedAt: nextVersionUpdatedAt,
      secondarySpreadsheetUrl: nextSecondaryUrl,
      secondarySheetName: nextSecondarySheetName,
      enableAdminSheetChangePopup: nextAdminPopup,
      message: sheetCreated && periodSheet
        ? "Tetapan disimpan & helaian sasaran '" + periodSheet.getName() + "' telah dicipta secara automatik."
        : "Tetapan admin, dual-sheet dan versi telah berjaya disimpan ke helaian SETTINGS."
    };
  } catch (err) {
    return {
      status: "error",
      message: err ? err.toString() : "Gagal menyimpan tetapan."
    };
  }
}

function gasSubmitApplication(data) {
  try {
    var payload = data || {};
    if (!payload.timestamp) {
      payload.timestamp = new Date().toISOString();
    }
    var activeUrl = getActiveSheetUrl();
    var targetUrl = payload.recordSpreadsheetUrl || activeUrl;

    var savedSettings = null;
    try {
      savedSettings = readSettingsFromSheet();
    } catch (setErr) {}

    var notifyEnabled = typeof payload.enableSaveNotification === "boolean"
      ? payload.enableSaveNotification
      : (savedSettings ? savedSettings.enableSaveNotification : true);

    // >>> [SEMAK DI SINI] Pautan folder rujukan Surat Kelulusan
    var folderReferenceUrl = payload.approvalFolderUrl || (savedSettings ? savedSettings.approvalFolderUrl : "") || DEFAULT_APPROVAL_FOLDER_URL;

    // 1. Muat naik fail Surat Kelulusan ke Folder Google Drive Rujukan jika ada fail dimuat naik
    var finalSuratValue = payload.suratKelulusan || "";
    if (payload.suratKelulusanFile && payload.suratKelulusanFile.base64) {
      var uploadResult = saveApprovalFileToDrive(
        folderReferenceUrl,
        payload.tempohTugasan || "JADUAL",
        payload.namaPemohon || "PEMOHON",
        payload.suratKelulusanFile
      );
      if (!uploadResult.valid) {
        return {
          status: "folder_error",
          notifyUser: true,
          message: uploadResult.message
        };
      }
      finalSuratValue = uploadResult.fileUrl;
    }

    // 2. Simpan Respons Pemohon ke Sheet mengikut tempoh tugasan berkenaan
    var ss = getTargetSpreadsheet(targetUrl);
    var rawDateCols = payload.sheetDateColumns || payload.dateColumns || [];
    var dateCols = rawDateCols.map(formatDateHeader);
    var orderedShifts = payload.orderedShifts || [];

    var sheet = getOrCreateTargetSheet(ss, targetUrl, payload.tempohTugasan || "JADUAL", dateCols);
    normalizeTargetSheetDateHeaders_(sheet);
    ensureUniqIdColumnInTargetSheet_(sheet, ss);

    var lastCol = Math.max(sheet.getLastColumn(), 6 + dateCols.length);
    var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
    var normalizedHeaders = headers.map(function(h) {
      return String(h).replace(/\\s+/g, " ").trim();
    });

    var rowValues = [];
    for (var cIdx = 0; cIdx < headers.length; cIdx++) {
      rowValues.push("");
    }

    var tsCol = findAnyHeaderIndex(normalizedHeaders, ["Timestamp", "Cap Masa", "Masa"], -1);
    var emailCol = findAnyHeaderIndex(normalizedHeaders, ["Email Address", "Email", "Emel", "Alamat Emel"], -1);
    var warningCol = findAnyHeaderIndex(normalizedHeaders, ["PERINGATAN PENTING", "PERINGATAN"], -1);
    var uniqCol = findAnyHeaderIndex(normalizedHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
    var bilCol = findAnyHeaderIndex(normalizedHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID"], -1);
    var nameCol = findAnyHeaderIndex(normalizedHeaders, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
    var suratCol = findAnyHeaderIndex(normalizedHeaders, ["Surat Kelulusan", "Surat"], -1);

    var staffLookup = readMirrorStaffDirectory_(ss);
    var cleanNameKey = normalizeMirrorName_(payload.namaPemohon || "");
    var matchedStaff = staffLookup.byName[cleanNameKey];
    var resolvedApplicantUniqId = (matchedStaff && matchedStaff.uniqId) ? matchedStaff.uniqId : (payload.uniqId || "");
    var resolvedApplicantBil = (matchedStaff && matchedStaff.bil) ? matchedStaff.bil : "";
    payload.uniqId = resolvedApplicantUniqId;

    if (tsCol >= 0) {
      rowValues[tsCol] = payload.timestamp ? new Date(payload.timestamp) : new Date();
    }
    if (emailCol >= 0) {
      rowValues[emailCol] = payload.email || "";
    }
    if (warningCol >= 0) {
      rowValues[warningCol] = "FAHAM & DISAHKAN";
    }
    if (uniqCol >= 0) {
      rowValues[uniqCol] = resolvedApplicantUniqId;
    }
    if (bilCol >= 0 && resolvedApplicantBil !== "") {
      rowValues[bilCol] = resolvedApplicantBil;
    }
    if (nameCol >= 0) {
      rowValues[nameCol] = payload.namaPemohon || "";
    }
    if (suratCol >= 0) {
      rowValues[suratCol] = finalSuratValue;
    }

    for (var i = 0; i < dateCols.length; i++) {
      var targetDateHeader = dateCols[i];
      var colIdx = findHeaderIndex(normalizedHeaders, targetDateHeader, -1);
      if (colIdx !== -1) {
        rowValues[colIdx] = orderedShifts[i] || "";
      }
    }

    var lastRow = sheet.getLastRow();
    var existingRowIndex = -1;
    if (lastRow >= 2 && nameCol >= 0 && payload.namaPemohon) {
      var names = sheet.getRange(2, nameCol + 1, lastRow - 1, 1).getValues();
      for (var r = 0; r < names.length; r++) {
        if (String(names[r][0]).trim().toUpperCase() === String(payload.namaPemohon).trim().toUpperCase()) {
          existingRowIndex = r + 2;
          break;
        }
      }
    }

    if (existingRowIndex !== -1) {
      sheet.getRange(existingRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sheet.appendRow(rowValues);
    }

    sortTargetSheetByUniqId_(sheet, ss);

    // Auto-simpan respon pertama (Email, Nama, No Telefon) & kemaskini No Telefon ke helaian 'ROSTER NAMA'
    var staffDirSaved = false;
    if (payload.namaPemohon && (payload.noTelefon || payload.email)) {
      try {
        var staffDirResult = upsertStaffDirectoryPPPU5(
          ss,
          payload.email || "",
          payload.namaPemohon,
          payload.noTelefon || "",
          true
        );
        if (staffDirResult && staffDirResult.status === "error") {
          return {
            status: "error",
            notifyUser: true,
            message: "Rekod jadual disimpan, tetapi gagal auto-simpan ke helaian '" + STAFF_DIRECTORY_SHEET_NAME + "': " + (staffDirResult.message || "Ralat tidak diketahui.")
          };
        }
        staffDirSaved = Boolean(staffDirResult && staffDirResult.saved);
      } catch (dirErr) {
        return {
          status: "error",
          notifyUser: true,
          message: "Rekod jadual disimpan, tetapi berlaku ralat semasa auto-simpan ke helaian '" + STAFF_DIRECTORY_SHEET_NAME + "': " + (dirErr ? dirErr.toString() : "Ralat tidak diketahui.")
        };
      }
    }

    if (payload.sendEmailCopy && payload.email) {
      var summaryLines = [];
      for (var j = 0; j < dateCols.length; j++) {
        if (orderedShifts[j]) {
          summaryLines.push("- " + dateCols[j] + ": " + orderedShifts[j]);
        }
      }
      var emailBody =
        "Salinan Permohonan Jadual Tugas PPP U5 (" + payload.tempohTugasan + ")\\n\\n" +
        "Nama Pemohon: " + payload.namaPemohon + "\\n" +
        "No. Telefon: " + (payload.noTelefon || "-") + "\\n" +
        "Surat Kelulusan: " + (finalSuratValue || "-") + "\\n\\n" +
        "Pilihan Syif / Status:\\n" +
        (summaryLines.length > 0 ? summaryLines.join("\\n") : "Tiada syif khusus dipilih.");
      try {
        MailApp.sendEmail(
          payload.email,
          "Salinan Permohonan Jadual Tugas PPP U5 (" + payload.tempohTugasan + ")",
          emailBody
        );
      } catch (mailErr) {}
    }

    // Auto-kemaskini Sheet Mirror jika MIRROR_SHEET_NAME telah diisi secara manual oleh Admin
    if (String(MIRROR_SHEET_NAME || "").trim() !== "") {
      try {
        syncMirrorSheetByUniqId(ss, sheet);
      } catch (mirrorErr) {}
    }

    // 3. Simpan Data yang SAMA ke Google Sheet Kedua (Dual Sheet) jika dikonfigurasi
    var secondarySave = {
      attempted: false,
      success: false,
      sheetName: "",
      sheetUrl: "",
      message: ""
    };
    var secUrl = String(
      payload.secondarySpreadsheetUrl ||
      (savedSettings && savedSettings.secondarySpreadsheetUrl) ||
      DEFAULT_SECONDARY_SPREADSHEET_URL ||
      ""
    ).trim();
    var secTabName = String(
      payload.secondarySheetName ||
      (savedSettings && savedSettings.secondarySheetName) ||
      DEFAULT_SECONDARY_SHEET_NAME ||
      ""
    ).trim();

    if (secUrl || secTabName) {
      secondarySave.attempted = true;
      try {
        var ss2 = ss;
        if (secUrl) {
          var secId = extractSpreadsheetId(secUrl);
          if (!secId) {
            throw new Error("Format Pautan URL Google Sheet Kedua tidak sah.");
          }
          ss2 = SpreadsheetApp.openById(secId);
        }
        var targetSheet2 = getOrCreateNamedOrPeriodSheet_(ss2, secUrl, payload.tempohTugasan || "JADUAL", dateCols, secTabName);
        if (ss2.getId() === ss.getId() && targetSheet2.getSheetId() === sheet.getSheetId()) {
          throw new Error("Sheet Kedua merujuk kepada tab yang sama dengan Sheet Utama.");
        }
        writeApplicantRowToSheet_(targetSheet2, dateCols, orderedShifts, payload, finalSuratValue);
        sortTargetSheetByUniqId_(targetSheet2, ss2);
        if (ss2.getId() !== ss.getId() && payload.namaPemohon && (payload.noTelefon || payload.email)) {
          try {
            upsertStaffDirectoryPPPU5(ss2, payload.email || "", payload.namaPemohon, payload.noTelefon || "", true);
          } catch (secDirErr) {}
        }
        secondarySave.success = true;
        secondarySave.sheetName = targetSheet2.getName();
        secondarySave.sheetUrl = buildSheetUrlWithGid(ss2, targetSheet2);
        secondarySave.message = "Salinan data berjaya disimpan ke Sheet Kedua ('" + targetSheet2.getName() + "').";
      } catch (secErr) {
        secondarySave.success = false;
        secondarySave.message = secErr ? secErr.toString() : "Gagal menyimpan ke Sheet Kedua.";
      }
    }

    var targetSheetUrl = buildSheetUrlWithGid(ss, sheet);

    recordSheetDataUpdateEvent_(
      sheet.getName(),
      "",
      "Permohonan '" + (payload.namaPemohon || "-") + "' disimpan ke '" + sheet.getName() + "'" +
        (secondarySave.attempted && secondarySave.success ? " & '" + secondarySave.sheetName + "'" : "") + ".",
      "Borang Web"
    );

    return {
      status: "success",
      notifyUser: notifyEnabled,
      staffDirectorySaved: staffDirSaved,
      fileUrl: finalSuratValue,
      sheetUrl: targetSheetUrl,
      sheetName: sheet.getName(),
      uniqId: resolvedApplicantUniqId,
      secondarySave: secondarySave,
      message: secondarySave.attempted && secondarySave.success
        ? "Data berjaya disimpan ke 2 sheet: '" + sheet.getName() + "' dan '" + secondarySave.sheetName + "'."
        : "Data berjaya disimpan ke helaian '" + sheet.getName() + "'."
    };
  } catch (err) {
    return {
      status: "error",
      notifyUser: true,
      message: err ? err.toString() : "Ralat tidak diketahui."
    };
  }
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : "";

  if (action === "checkDriveFolder") {
    return ContentService.createTextOutput(JSON.stringify(gasCheckDriveFolder(e.parameter.folderUrl || "")))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getTargetSheetUrl") {
    return ContentService.createTextOutput(
      JSON.stringify(
        gasGetTargetSheetUrl(
          e.parameter.tempoh || "",
          e.parameter.firstDate || "",
          e.parameter.fallbackUrl || ""
        )
      )
    ).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getStaffDirectory") {
    return ContentService.createTextOutput(JSON.stringify(gasGetStaffDirectory(e.parameter.fallbackUrl || "")))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "lookupStaffPhone") {
    return ContentService.createTextOutput(
      JSON.stringify(
        gasLookupStaffPhone(
          e.parameter.nama || e.parameter.namaPemohon || "",
          e.parameter.fallbackUrl || "",
          e.parameter.email || ""
        )
      )
    ).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getConfig") {
    return ContentService.createTextOutput(JSON.stringify(gasGetConfig()))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getGoogleUserSession") {
    return ContentService.createTextOutput(JSON.stringify(getGoogleUserSession()))
      .setMimeType(ContentService.MimeType.JSON);
  }

  if (action === "getSheetMonitorStatus") {
    return ContentService.createTextOutput(
      JSON.stringify(
        gasGetSheetMonitorStatus(
          e.parameter.secondaryUrl || "",
          e.parameter.secondarySheetName || "",
          e.parameter.fallbackPrimaryUrl || "",
          e.parameter.tempoh || "",
          e.parameter.firstDate || ""
        )
      )
    ).setMimeType(ContentService.MimeType.JSON);
  }

  // Utamakan fail HTML "Index.html" terus di dalam Google Apps Script jika wujud
  try {
    return HtmlService.createHtmlOutputFromFile("Index")
      .setTitle("Permohonan Jadual Tugas PPP U5")
      .addMetaTag("viewport", "width=device-width, initial-scale=1.0")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  } catch (htmlErr) {
    // Fallback iframe ke pautan web luar jika fail Index.html belum ditambah dalam projek GAS
    var gasEndpoint = DEFAULT_GAS_WEB_APP_URL;
    try {
      gasEndpoint = ScriptApp.getService().getUrl() || DEFAULT_GAS_WEB_APP_URL;
    } catch (err) {}

    var targetWebUrl = PROJECT_WEB_APP_URL;
    if (gasEndpoint) {
      var separator = targetWebUrl.indexOf("?") === -1 ? "?" : "&";
      targetWebUrl += separator + "gasUrl=" + encodeURIComponent(gasEndpoint);
    }

    var html = [
      "<!DOCTYPE html>",
      "<" + "html lang='ms'>",
      "<" + "head>",
      "  <meta charset='UTF-8' />",
      "  <meta name='viewport' content='width=device-width, initial-scale=1.0' />",
      "  <" + "title>Permohonan Jadual Tugas PPP U5<" + "/title>",
      "  <" + "style>",
      "    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #f8fafc; font-family: system-ui, -apple-system, sans-serif; }",
      "    iframe { border: 0; width: 100%; height: 100%; display: block; }",
      "  <" + "/style>",
      "<" + "/head>",
      "<" + "body>",
      "  <" + "iframe src='" + targetWebUrl + "' allow='clipboard-write; clipboard-read' allowfullscreen><" + "/iframe>",
      "<" + "/body>",
      "<" + "/html>"
    ].join("\\n");

    return HtmlService.createHtmlOutput(html)
      .setTitle("Permohonan Jadual Tugas PPP U5")
      .addMetaTag("viewport", "width=device-width, initial-scale=1.0")
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
}

function getGoogleUserSession() {
  var email = "";
  var effectiveEmail = "";
  var name = "";
  try {
    var activeUser = Session.getActiveUser();
    if (activeUser && activeUser.getEmail()) {
      email = String(activeUser.getEmail()).trim();
    }
  } catch (err) {
    email = "";
  }
  try {
    var effUser = Session.getEffectiveUser();
    if (effUser && effUser.getEmail()) {
      effectiveEmail = String(effUser.getEmail()).trim();
    }
  } catch (err2) {
    effectiveEmail = "";
  }
  // Elakkan kebocoran emel Admin apabila Web App dijalankan sebagai "Execute as: Me"
  if (!email || (effectiveEmail && email.toLowerCase() === effectiveEmail.toLowerCase())) {
    return {
      status: "ok",
      detected: false,
      email: "",
      name: ""
    };
  }
  if (email.indexOf("@") !== -1) {
    var localPart = email.split("@")[0];
    name = localPart.charAt(0).toUpperCase() + localPart.slice(1);
  }
  return {
    status: "ok",
    detected: Boolean(email),
    email: email,
    name: name
  };
}

function doPost(e) {
  try {
    var rawContents = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var data = JSON.parse(rawContents);

    if (data.action === "saveConfig" && data.config) {
      return ContentService.createTextOutput(JSON.stringify(gasSaveConfig(data.config)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "testDriveWrite") {
      return ContentService.createTextOutput(JSON.stringify(gasTestDriveWrite(data.folderUrl)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "saveStaffPhone") {
      return ContentService.createTextOutput(JSON.stringify(gasSaveStaffPhone(data)))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === "syncPrimaryToSecondary") {
      return ContentService.createTextOutput(
        JSON.stringify(
          gasSyncPrimaryToSecondary(
            data.secondarySpreadsheetUrl || "",
            data.secondarySheetName || "",
            data.recordSpreadsheetUrl || "",
            data.tempohTugasan || "",
            data.firstDateHeader || ""
          )
        )
      ).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify(gasSubmitApplication(data)))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      notifyUser: true,
      message: err.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function findHeaderIndex(normalizedHeaders, targetName, fallbackIndex) {
  var targetUpper = String(targetName).replace(/\\s+/g, " ").trim().toUpperCase();
  for (var i = 0; i < normalizedHeaders.length; i++) {
    if (normalizedHeaders[i].toUpperCase() === targetUpper) {
      return i;
    }
  }
  return fallbackIndex;
}

function getOrCreateTargetSheet(ss, targetUrl, tempohTugasan, dateCols) {
  var expectedSheetName = tempohTugasan ? ("TUGAS PPPU5 " + tempohTugasan) : "";
  if (expectedSheetName) {
    var namedSheet = ss.getSheetByName(expectedSheetName);
    if (namedSheet) {
      return namedSheet;
    }
  }

  var firstDateHeader = dateCols && dateCols.length > 0 ? dateCols[0] : "";
  var matchedSheet = findTargetSheetForPeriod(ss, tempohTugasan || "", firstDateHeader, targetUrl || "");
  if (matchedSheet) {
    return matchedSheet;
  }

  return autoCreateTempohSheet(ss, tempohTugasan, dateCols);
}

function autoCreateTempohSheet(ss, tempohTugasan, dateCols) {
  var sheetName = "TUGAS PPPU5 " + tempohTugasan;
  var sheet = findSheetCaseInsensitive_(ss, sheetName);

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  if (sheet.getLastRow() === 0) {
    var formattedDateCols = (dateCols || []).map(formatDateHeader);
    var headers = [
      "Timestamp",
      "Email Address",
      "PERINGATAN PENTING ",
      "UNIQ ID",
      "NAMA PEMOHON "
    ].concat(formattedDateCols).concat(["Surat Kelulusan"]);

    sheet.getRange(1, 1, 1, headers.length).setNumberFormat("@");
    sheet.appendRow(headers);
    var headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange
      .setNumberFormat("@")
      .setFontWeight("bold")
      .setBackground("#0288d1")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    sheet.setFrozenRows(1);
    sheet.getRange("D:D").setNumberFormat("@");
  } else {
    normalizeTargetSheetDateHeaders_(sheet);
    ensureUniqIdColumnInTargetSheet_(sheet, ss);
  }

  return sheet;
}

/**
 * Jalankan fungsi ini SEKALI SAHAJA di Google Apps Script Editor
 * (Pilih 'authorizeDriveAndSheets' di menu atas -> klik Run -> Review permissions -> Allow)
 * untuk meluluskan kebenaran PENUH Google Drive (baca & tulis), Google Sheets, dan Emel.
 */
function authorizeDriveAndSheets() {
  var ss = getTargetSpreadsheet();
  var rootFolder = DriveApp.getRootFolder();
  var tempFile = rootFolder.createFile("_ujian_skop_drive_pppu5.txt", "Ujian kebenaran tulis Google Drive", MimeType.PLAIN_TEXT);
  tempFile.setTrashed(true);
  var folderCheck = DEFAULT_APPROVAL_FOLDER_URL ? validateDriveFolder(DEFAULT_APPROVAL_FOLDER_URL) : null;
  Logger.log("Spreadsheet aktif: " + (ss ? ss.getName() : "Tiada"));
  Logger.log("Drive Tulis & Baca berjaya diluluskan pada: " + rootFolder.getName());
  if (folderCheck) {
    Logger.log("Status Folder Rujukan: " + JSON.stringify(folderCheck));
  }
  return "Kebenaran Penuh Google Drive (Baca & Tulis) serta Sheets berjaya diluluskan!";
}

/**
 * Pilihan Tambahan (Untuk Akaun Google Baharu):
 * Jalankan fungsi ini di Apps Script Editor jika mahu skrip cipta folder baharu secara automatik
 * dalam Google Drive akaun anda dan simpan linknya ke tab SETTINGS.
 */
function setupFolderBaruDiDrive() {
  var folderName = "Surat Kelulusan PPP U5";
  var existing = DriveApp.getFoldersByName(folderName);
  var folder = existing.hasNext() ? existing.next() : DriveApp.createFolder(folderName);
  var folderUrl = folder.getUrl();
  var ss = getTargetSpreadsheet();
  var activeUrl = getActiveSheetUrl(ss);
  var configSheet = ss.getSheetByName("SETTINGS");
  if (configSheet && configSheet.getLastRow() >= 2) {
    configSheet.getRange(2, 6).setValue(activeUrl);
    configSheet.getRange(2, 7).setValue(activeUrl);
    configSheet.getRange(2, 10).setValue(folderUrl);
  }
  Logger.log("Folder Drive Berjaya Disediakan: " + folderUrl);
  Logger.log("Sila salin URL di atas ke DEFAULT_APPROVAL_FOLDER_URL dalam Code.gs.");
  return folderUrl;
}

/**
 * Fungsi Tambahan: Auto-cipta helaian 'ROSTER NAMA' dengan header Email, Nama, No Telefon.
 * Helaian ini juga dicipta automatik apabila borang dibuka atau respon pertama dihantar.
 */
function setupSenaraiNamaPPPU5() {
  var ss = getTargetSpreadsheet();
  var sheet = getOrCreateStaffDirectorySheet(ss);
  Logger.log("Helaian '" + sheet.getName() + "' sedia digunakan: " + buildSheetUrlWithGid(ss, sheet));
  return buildSheetUrlWithGid(ss, sheet);
}

// ============================================================================
// FUNGSI MIRROR SHEET & JANA UNIQ ID ("PPP00" + NOID)
// ============================================================================

function janaUniqIdDariListNama(customSheetName) {
  var ss = getTargetSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet aktif tidak dijumpai.");
  }

  var targetName = String(customSheetName || MIRROR_STAFF_LIST_SHEET_NAME || STAFF_DIRECTORY_SHEET_NAME || "").trim();
  var sheet = findSheetCaseInsensitive_(ss, targetName) || findStaffDirectorySheet(ss) || ss.getActiveSheet();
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
  var normHeaders = headers.map(function(h) {
    return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase();
  });

  var noColIdx = findMirrorHeaderIdx_(normHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID", "ID"], -1);
  var nameColIdx = findMirrorHeaderIdx_(normHeaders, ["NAMA", "NAMA PENUH", "NAMA PEMOHON", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var uniqColIdx = findMirrorHeaderIdx_(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);

  if (nameColIdx === -1) {
    throw new Error("Lajur pengepala 'NAMA' tidak dijumpai dalam helaian '" + sheet.getName() + "'.");
  }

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
  return { status: "ok", sheetName: sheet.getName(), totalGenerated: generatedCount };
}

function syncMirrorSheetByUniqId(ssParam, sourceSheetParam) {
  var ss = ssParam || getTargetSpreadsheet();
  if (!ss) {
    throw new Error("Spreadsheet aktif tidak dijumpai.");
  }

  var targetMirrorName = String(MIRROR_SHEET_NAME || "").trim();
  if (!targetMirrorName) {
    var missingNameMsg =
      "Nama sheet Mirror belum diisi! Sila buka Kod Apps Script dan masukkan nama sheet Mirror yang anda sudah namakan pada baris:\\n\\n" +
      'var MIRROR_SHEET_NAME = "NAMA_SHEET_MIRROR_ANDA";';
    notifyMirrorUser_(missingNameMsg);
    return { status: "error", message: missingNameMsg };
  }

  var mirrorSheet = findSheetCaseInsensitive_(ss, targetMirrorName);
  if (!mirrorSheet) {
    var notFoundMsg =
      "Sheet Mirror '" + targetMirrorName + "' tidak dijumpai.\\n\\n" +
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

  var staffInfo = readMirrorStaffDirectory_(ss);
  var srcLastCol = Math.max(1, sourceSheet.getLastColumn());
  var srcLastRow = sourceSheet.getLastRow();
  var srcHeaders = sourceSheet.getRange(1, 1, 1, srcLastCol).getDisplayValues()[0];
  var normSrcHeaders = srcHeaders.map(function(h) {
    return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase();
  });

  var srcUniqIdx = findMirrorHeaderIdx_(normSrcHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  var srcBilIdx = findMirrorHeaderIdx_(normSrcHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID"], -1);
  var srcNameIdx = findMirrorHeaderIdx_(normSrcHeaders, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var srcEmailIdx = findMirrorHeaderIdx_(normSrcHeaders, ["EMAIL ADDRESS", "EMAIL", "EMEL", "ALAMAT EMEL"], -1);

  var sourceRowsByName = {};
  var extraSourceRows = [];

  if (srcLastRow >= 2) {
    var srcValues = sourceSheet.getRange(2, 1, srcLastRow - 1, srcLastCol).getDisplayValues();
    for (var r = 0; r < srcValues.length; r++) {
      var row = srcValues[r];
      var rowName = srcNameIdx >= 0 ? normalizeMirrorName_(row[srcNameIdx]) : "";
      var rowUniq = srcUniqIdx >= 0 ? String(row[srcUniqIdx] || "").trim().toUpperCase() : "";
      var rowBil = srcBilIdx >= 0 ? String(row[srcBilIdx] || "").trim() : "";
      if (!rowName && !rowUniq) continue;
      var recordObj = { rawRow: row, nameUpper: rowName, sourceUniqId: rowUniq, sourceBil: rowBil };
      if (rowName && !sourceRowsByName[rowName]) {
        sourceRowsByName[rowName] = recordObj;
      } else {
        extraSourceRows.push(recordObj);
      }
    }
  }

  var prependUniqCol = srcUniqIdx === -1;
  var mirrorHeaders = prependUniqCol ? ["UNIQ ID"].concat(srcHeaders) : srcHeaders.slice();
  var combinedRows = [];
  var matchedNames = {};

  if (MIRROR_INCLUDE_UNSUBMITTED_STAFF && staffInfo.list.length > 0) {
    for (var s = 0; s < staffInfo.list.length; s++) {
      var staff = staffInfo.list[s];
      var matched = staff.nameUpper ? sourceRowsByName[staff.nameUpper] : null;
      if (matched) matchedNames[staff.nameUpper] = true;
      var finalUniq = staff.uniqId || (matched ? matched.sourceUniqId : "") || "";
      var finalBil = (matched && matched.sourceBil) ? matched.sourceBil : (staff.bil || "");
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
        if (srcBilIdx >= 0 && srcBilIdx < baseRow.length && finalBil !== "") {
          baseRow[srcBilIdx] = finalBil;
        }
      }
      var finalRow = prependUniqCol ? [finalUniq].concat(baseRow) : setRowUniqValue_(baseRow, srcUniqIdx, finalUniq);
      combinedRows.push({ uniqId: finalUniq, bil: finalBil, nameUpper: staff.nameUpper, values: finalRow });
    }
  }

  var allSourceKeys = Object.keys(sourceRowsByName);
  for (var k = 0; k < allSourceKeys.length; k++) {
    var keyName = allSourceKeys[k];
    if (matchedNames[keyName]) continue;
    var srcRec = sourceRowsByName[keyName];
    var staffMatch = staffInfo.byName[keyName] || (srcRec.sourceUniqId ? staffInfo.byUniqId[srcRec.sourceUniqId] : null);
    var resolvedUniq = (staffMatch && staffMatch.uniqId) || srcRec.sourceUniqId || "";
    var resolvedBil = srcRec.sourceBil || (staffMatch && staffMatch.bil) || "";
    var outRow = prependUniqCol
      ? [resolvedUniq].concat(srcRec.rawRow)
      : setRowUniqValue_(srcRec.rawRow.slice(), srcUniqIdx, resolvedUniq);
    combinedRows.push({ uniqId: resolvedUniq, bil: resolvedBil, nameUpper: keyName, values: outRow });
  }

  for (var ex = 0; ex < extraSourceRows.length; ex++) {
    var exRec = extraSourceRows[ex];
    var exStaff = (exRec.nameUpper ? staffInfo.byName[exRec.nameUpper] : null) || (exRec.sourceUniqId ? staffInfo.byUniqId[exRec.sourceUniqId] : null);
    var exUniq = (exStaff && exStaff.uniqId) || exRec.sourceUniqId || "";
    var exBil = exRec.sourceBil || (exStaff && exStaff.bil) || "";
    var exRow = prependUniqCol
      ? [exUniq].concat(exRec.rawRow)
      : setRowUniqValue_(exRec.rawRow.slice(), srcUniqIdx, exUniq);
    combinedRows.push({ uniqId: exUniq, bil: exBil, nameUpper: exRec.nameUpper, values: exRow });
  }

  combinedRows.sort(function(a, b) {
    return compareByUniqBilName_(a.uniqId, b.uniqId, a.bil, b.bil, a.nameUpper, b.nameUpper);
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

  return {
    status: "ok",
    mirrorSheetName: mirrorSheet.getName(),
    sourceSheetName: sourceSheet.getName(),
    totalRows: combinedRows.length
  };
}

function onEdit(e) {
  try {
    if (!e || !e.range) return;
    var sh = e.range.getSheet();
    if (!sh) return;
    var shName = sh.getName();
    if (String(shName || "").trim().toUpperCase() === "SETTINGS") return;

    var a1 = e.range.getA1Notation();
    var rowNum = e.range.getRow();
    var colNum = e.range.getColumn();
    var headerVal = "";
    var rowOwner = "";
    try {
      if (rowNum > 1 && colNum >= 1) {
        headerVal = String(sh.getRange(1, colNum).getDisplayValue() || "").trim();
      }
      if (rowNum > 1) {
        var firstCols = sh.getRange(rowNum, 1, 1, Math.min(4, Math.max(1, sh.getLastColumn()))).getDisplayValues()[0];
        for (var c = firstCols.length - 1; c >= 0; c--) {
          var cand = String(firstCols[c] || "").trim();
          if (cand && cand.indexOf("@") === -1 && cand.toUpperCase() !== "FAHAM & DISAHKAN") {
            rowOwner = cand;
            break;
          }
        }
      }
    } catch (metaErr) {}

    var valPreview = "";
    try {
      valPreview = typeof e.value !== "undefined" ? String(e.value || "") : String(e.range.getDisplayValue() || "");
    } catch (valErr) {}
    if (valPreview.length > 40) valPreview = valPreview.slice(0, 37) + "...";

    var summary =
      "Sel " + a1 +
      (rowOwner ? " (Rekod: " + rowOwner + ")" : "") +
      (headerVal ? " [Lajur: " + headerVal + "]" : "") +
      (valPreview !== "" ? ' diubah kepada "' + valPreview + '"' : " dikosongkan / diubah");

    recordSheetDataUpdateEvent_(shName, a1, summary, "Suntingan Terus Google Sheet");
  } catch (err) {}
}

function onEditMirrorAutoSync(e) {
  try {
    var mirrorName = String(MIRROR_SHEET_NAME || "").trim();
    if (!mirrorName) return;
    var ss = (e && e.source) ? e.source : getTargetSpreadsheet();
    if (!ss) return;
    var editedSheet = e && e.range ? e.range.getSheet() : null;
    if (editedSheet && editedSheet.getName().trim().toUpperCase() === mirrorName.toUpperCase()) {
      return;
    }
    syncMirrorSheetByUniqId(ss, null);
  } catch (err) {}
}

function setupAutoMirrorTrigger() {
  var ss = getTargetSpreadsheet();
  if (!ss) throw new Error("Spreadsheet aktif tidak dijumpai.");
  var existingTriggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existingTriggers.length; i++) {
    if (existingTriggers[i].getHandlerFunction() === "onEditMirrorAutoSync") {
      ScriptApp.deleteTrigger(existingTriggers[i]);
    }
  }
  ScriptApp.newTrigger("onEditMirrorAutoSync").forSpreadsheet(ss).onEdit().create();
  notifyMirrorUser_("Trigger Auto-Mirror ('onEditMirrorAutoSync') berjaya diaktifkan!");
}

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

function findSheetCaseInsensitive_(ss, name) {
  if (!ss || !name) return null;
  var exact = ss.getSheetByName(name);
  if (exact) return exact;
  var targetUpper = String(name).trim().toUpperCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (String(sheets[i].getName() || "").trim().toUpperCase() === targetUpper) return sheets[i];
  }
  return null;
}

function findMirrorHeaderIdx_(normalizedHeaders, candidates, fallbackIdx) {
  for (var c = 0; c < candidates.length; c++) {
    var target = String(candidates[c]).replace(/\\s+/g, " ").trim().toUpperCase();
    for (var i = 0; i < normalizedHeaders.length; i++) {
      if (normalizedHeaders[i] === target) return i;
    }
  }
  return fallbackIdx;
}

function normalizeMirrorName_(val) {
  return String(val || "").replace(/\\s+/g, " ").trim().toUpperCase();
}

function resolveMirrorSourceSheet_(ss, sourceSheetParam, mirrorName) {
  if (sourceSheetParam && sourceSheetParam.getName().trim().toUpperCase() !== mirrorName.toUpperCase()) {
    return sourceSheetParam;
  }
  var manualSource = String(MIRROR_SOURCE_SHEET_NAME || "").trim();
  if (manualSource) return findSheetCaseInsensitive_(ss, manualSource);
  var mirrorUpper = String(mirrorName || "").trim().toUpperCase();
  var staffUpper = String(MIRROR_STAFF_LIST_SHEET_NAME || STAFF_DIRECTORY_SHEET_NAME || "").trim().toUpperCase();
  try {
    var active = ss.getActiveSheet();
    if (active) {
      var activeUpper = active.getName().trim().toUpperCase();
      if (activeUpper !== mirrorUpper && activeUpper !== "SETTINGS" && activeUpper !== staffUpper && activeUpper.indexOf("TUGAS PPPU5") === 0) {
        return active;
      }
    }
  } catch (e) {}
  var sheets = ss.getSheets();
  var lastDutySheet = null;
  for (var i = 0; i < sheets.length; i++) {
    var sUpper = sheets[i].getName().trim().toUpperCase();
    if (sUpper === mirrorUpper || sUpper === "SETTINGS" || sUpper === staffUpper) continue;
    if (sUpper.indexOf("TUGAS PPPU5") === 0) lastDutySheet = sheets[i];
  }
  return lastDutySheet;
}

function readMirrorStaffDirectory_(ss) {
  var list = [];
  var byName = {};
  var byUniqId = {};
  var staffSheet =
    findStaffDirectorySheet(ss, DEFAULT_STAFF_DIRECTORY_GID) ||
    findSheetCaseInsensitive_(ss, MIRROR_STAFF_LIST_SHEET_NAME);
  if (!staffSheet || staffSheet.getLastRow() < 2) return { list: list, byName: byName, byUniqId: byUniqId };

  var lastCol = Math.max(1, staffSheet.getLastColumn());
  var headers = staffSheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normHeaders = headers.map(function(h) {
    return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase();
  });

  var uniqIdx = findMirrorHeaderIdx_(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  var noIdx = findMirrorHeaderIdx_(normHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID", "ID"], -1);
  var nameIdx = findMirrorHeaderIdx_(normHeaders, ["NAMA", "NAMA PENUH", "NAMA PEMOHON", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var emailIdx = findMirrorHeaderIdx_(normHeaders, ["EMAIL", "EMAIL ADDRESS", "EMEL", "ALAMAT EMEL"], -1);
  var phoneIdx = findMirrorHeaderIdx_(normHeaders, ["NO TELEFON", "NO. TELEFON", "NO TELEFON BIMBIT", "TELEFON", "NO TEL"], -1);
  if (nameIdx === -1) return { list: list, byName: byName, byUniqId: byUniqId };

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
    var entry = { uniqId: resolvedUniq, bil: rawNo, namaAsal: rawName, nameUpper: nameUpper, email: emailVal, noTelefon: phoneVal };
    list.push(entry);
    byName[nameUpper] = entry;
    if (resolvedUniq) {
      byUniqId[resolvedUniq] = entry;
    }
    seq++;
  }
  list.sort(function(a, b) {
    return compareByUniqBilName_(a.uniqId, b.uniqId, a.bil, b.bil, a.nameUpper, b.nameUpper);
  });
  return { list: list, byName: byName, byUniqId: byUniqId };
}

function compareNaturalNumericText_(valA, valB) {
  var aS = String(valA || "").trim().toUpperCase();
  var bS = String(valB || "").trim().toUpperCase();
  if (!aS && !bS) return 0;
  if (!aS) return 1;
  if (!bS) return -1;
  var aNumOnly = aS.match(/^0*(\\d+)$/);
  var bNumOnly = bS.match(/^0*(\\d+)$/);
  if (aNumOnly && bNumOnly) {
    var numDiff = parseInt(aNumOnly[1], 10) - parseInt(bNumOnly[1], 10);
    if (numDiff !== 0) return numDiff;
  }
  var aNumMatch = aS.match(/^([A-Z]+?)0*(\\d+)$/);
  var bNumMatch = bS.match(/^([A-Z]+?)0*(\\d+)$/);
  if (aNumMatch && bNumMatch && aNumMatch[1] === bNumMatch[1]) {
    var diff = parseInt(aNumMatch[2], 10) - parseInt(bNumMatch[2], 10);
    if (diff !== 0) return diff;
  }
  if (aS.indexOf("PPP00") === 0 && bS.indexOf("PPP00") === 0) {
    var aTail = Number(aS.slice(5));
    var bTail = Number(bS.slice(5));
    if (!isNaN(aTail) && !isNaN(bTail) && aTail !== bTail) return aTail - bTail;
  }
  return aS.localeCompare(bS);
}

function compareByUniqBilName_(uniqA, uniqB, bilA, bilB, nameA, nameB) {
  var uCmp = compareNaturalNumericText_(uniqA, uniqB);
  if (uCmp !== 0) return uCmp;
  var bCmp = compareNaturalNumericText_(bilA, bilB);
  if (bCmp !== 0) return bCmp;
  return String(nameA || "").localeCompare(String(nameB || ""));
}

function compareUniqIdNatural_(uniqA, uniqB, nameA, nameB) {
  return compareByUniqBilName_(uniqA, uniqB, "", "", nameA, nameB);
}

function createEmptyArray_(len) {
  var arr = [];
  for (var i = 0; i < len; i++) arr.push("");
  return arr;
}

function setRowUniqValue_(row, uniqIdx, uniqVal) {
  if (uniqIdx >= 0 && uniqIdx < row.length) row[uniqIdx] = uniqVal;
  return row;
}

function notifyMirrorUser_(msg) {
  Logger.log(msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
}

// ============================================================================
// FUNGSI SIMPANAN DUA SHEET (DUAL SHEET) & PEMANTAUAN PERUBAHAN SHEET (ADMIN)
// ============================================================================

function getOrCreateNamedOrPeriodSheet_(ssTarget, targetUrl, tempohTugasan, dateCols, explicitSheetName) {
  var cleanExplicit = String(explicitSheetName || "").trim();
  if (cleanExplicit) {
    var existingExplicit = findSheetCaseInsensitive_(ssTarget, cleanExplicit);
    if (!existingExplicit) {
      existingExplicit = ssTarget.insertSheet(cleanExplicit);
    }
    if (existingExplicit.getLastRow() === 0) {
      var formattedDateCols = (dateCols || []).map(formatDateHeader);
      var headers = [
        "Timestamp",
        "Email Address",
        "PERINGATAN PENTING ",
        "UNIQ ID",
        "NAMA PEMOHON "
      ].concat(formattedDateCols).concat(["Surat Kelulusan"]);
      existingExplicit.getRange(1, 1, 1, headers.length).setNumberFormat("@");
      existingExplicit.appendRow(headers);
      existingExplicit.getRange(1, 1, 1, headers.length)
        .setNumberFormat("@")
        .setFontWeight("bold")
        .setBackground("#0288d1")
        .setFontColor("#ffffff")
        .setHorizontalAlignment("center");
      existingExplicit.setFrozenRows(1);
      existingExplicit.getRange("D:D").setNumberFormat("@");
    }
    return existingExplicit;
  }
  return getOrCreateTargetSheet(ssTarget, targetUrl || "", tempohTugasan || "JADUAL", dateCols);
}

function normalizeTargetSheetDateHeaders_(sheet) {
  if (!sheet || sheet.getLastRow() === 0) return;
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headerRange = sheet.getRange(1, 1, 1, lastCol);
  var rawHeaders = headerRange.getValues()[0];
  var changed = false;
  var updatedHeaders = [];
  for (var i = 0; i < rawHeaders.length; i++) {
    var val = rawHeaders[i];
    if (Object.prototype.toString.call(val) === "[object Date]" && !isNaN(val.getTime())) {
      updatedHeaders.push(val.getDate() + " " + getMalayMonthShort_(val.getMonth() + 1));
      changed = true;
    } else {
      var str = String(val === null || val === undefined ? "" : val);
      var trimmedStr = str.trim();
      if (/^Date\\s*:/i.test(trimmedStr) || /^\\d{1,2}[A-Za-z]{3,4}$/.test(trimmedStr) || /^\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}/.test(trimmedStr)) {
        var normalized = formatDateHeader(str);
        if (normalized !== str) changed = true;
        updatedHeaders.push(normalized);
      } else {
        updatedHeaders.push(str);
      }
    }
  }
  headerRange.setNumberFormat("@");
  if (changed) {
    headerRange.setValues([updatedHeaders]);
  }
}

function ensureUniqIdColumnInTargetSheet_(sheet, ssParam) {
  if (!sheet || sheet.getLastRow() === 0) return -1;
  var ss = ssParam || sheet.getParent();
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normHeaders = headers.map(function(h) {
    return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase();
  });
  var uniqIdx = findAnyHeaderIndex(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  if (uniqIdx === -1) {
    if (lastCol >= 3) {
      sheet.insertColumnBefore(4);
      uniqIdx = 3;
      sheet.getRange(1, 4)
        .setNumberFormat("@")
        .setValue("UNIQ ID")
        .setFontWeight("bold")
        .setBackground("#0288d1")
        .setFontColor("#ffffff")
        .setHorizontalAlignment("center");
      sheet.getRange(1, 4, Math.max(2, sheet.getMaxRows()), 1).setNumberFormat("@");
    } else {
      uniqIdx = lastCol;
      var newColNum = uniqIdx + 1;
      sheet.getRange(1, newColNum)
        .setNumberFormat("@")
        .setValue("UNIQ ID")
        .setFontWeight("bold")
        .setBackground("#0288d1")
        .setFontColor("#ffffff")
        .setHorizontalAlignment("center");
      sheet.getRange(1, newColNum, Math.max(2, sheet.getMaxRows()), 1).setNumberFormat("@");
    }
    lastCol = Math.max(1, sheet.getLastColumn());
    headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
    normHeaders = headers.map(function(h) {
      return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase();
    });
  }

  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var nameIdx = findAnyHeaderIndex(normHeaders, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
    if (nameIdx >= 0) {
      var staffInfo = readMirrorStaffDirectory_(ss);
      var readCols = Math.max(lastCol, uniqIdx + 1);
      var rows = sheet.getRange(2, 1, lastRow - 1, readCols).getDisplayValues();
      var uniqColOut = [];
      var changed = false;
      for (var r = 0; r < rows.length; r++) {
        var currUniq = String(rows[r][uniqIdx] || "").trim().toUpperCase();
        var rName = nameIdx < readCols ? normalizeMirrorName_(rows[r][nameIdx]) : "";
        var staffMatch = rName ? staffInfo.byName[rName] : null;
        if (staffMatch && staffMatch.uniqId && currUniq !== staffMatch.uniqId) {
          currUniq = staffMatch.uniqId;
          changed = true;
        }
        uniqColOut.push([currUniq]);
      }
      if (changed) {
        var rng = sheet.getRange(2, uniqIdx + 1, uniqColOut.length, 1);
        rng.setNumberFormat("@");
        rng.setValues(uniqColOut);
      }
    }
  }
  return uniqIdx;
}

function sortTargetSheetByUniqId_(sheet, ssParam) {
  if (!sheet) return;
  var ss = ssParam || sheet.getParent();
  normalizeTargetSheetDateHeaders_(sheet);
  var uniqIdx = ensureUniqIdColumnInTargetSheet_(sheet, ss);

  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return;

  var staffInfo = readMirrorStaffDirectory_(ss);
  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normHeaders = headers.map(function(h) {
    return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase();
  });
  uniqIdx = findAnyHeaderIndex(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  var bilIdx = findAnyHeaderIndex(normHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID"], -1);
  var nameIdx = findAnyHeaderIndex(normHeaders, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  if (uniqIdx === -1 && bilIdx === -1 && nameIdx === -1) return;

  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var wrappedRows = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var nameVal = (nameIdx >= 0 && nameIdx < r.length) ? String(r[nameIdx] || "").trim() : "";
    var nameUpper = normalizeMirrorName_(nameVal);
    var rowUniq = (uniqIdx >= 0 && uniqIdx < r.length) ? String(r[uniqIdx] || "").trim().toUpperCase() : "";
    var rowBil = (bilIdx >= 0 && bilIdx < r.length) ? String(r[bilIdx] || "").trim() : "";

    var staffMatch = (nameUpper && staffInfo.byName[nameUpper])
      ? staffInfo.byName[nameUpper]
      : (rowUniq && staffInfo.byUniqId[rowUniq] ? staffInfo.byUniqId[rowUniq] : null);

    var uniqId = (staffMatch && staffMatch.uniqId) ? staffMatch.uniqId : rowUniq;
    var bilVal = rowBil !== "" ? rowBil : ((staffMatch && staffMatch.bil) ? staffMatch.bil : "");

    if (uniqIdx >= 0 && uniqIdx < r.length && uniqId) {
      r[uniqIdx] = uniqId;
    }
    if (bilIdx >= 0 && bilIdx < r.length && bilVal !== "" && !rowBil) {
      r[bilIdx] = bilVal;
    }
    if (nameIdx >= 0 && nameIdx < r.length && !nameVal && staffMatch && staffMatch.namaAsal) {
      r[nameIdx] = staffMatch.namaAsal;
      nameUpper = normalizeMirrorName_(staffMatch.namaAsal);
    }

    wrappedRows.push({
      uniqId: uniqId,
      bil: bilVal,
      nameUpper: nameUpper,
      values: r
    });
  }

  wrappedRows.sort(function(a, b) {
    return compareByUniqBilName_(a.uniqId, b.uniqId, a.bil, b.bil, a.nameUpper, b.nameUpper);
  });

  var sortedValues = [headers];
  for (var j = 0; j < wrappedRows.length; j++) {
    sortedValues.push(wrappedRows[j].values);
  }

  sheet.clearContents();
  sheet.getRange(1, 1, 1, lastCol).setNumberFormat("@");
  if (uniqIdx >= 0) {
    sheet.getRange(1, uniqIdx + 1, sortedValues.length, 1).setNumberFormat("@");
  }
  sheet.getRange(1, 1, sortedValues.length, lastCol).setValues(sortedValues);
  sheet.getRange(1, 1, 1, lastCol)
    .setNumberFormat("@")
    .setFontWeight("bold")
    .setBackground("#0288d1")
    .setFontColor("#ffffff")
    .setHorizontalAlignment("center");
  sheet.setFrozenRows(1);
}

function writeApplicantRowToSheet_(sheet, dateCols, orderedShifts, payload, finalSuratValue) {
  var ss = sheet.getParent();
  normalizeTargetSheetDateHeaders_(sheet);
  ensureUniqIdColumnInTargetSheet_(sheet, ss);

  var lastCol = Math.max(sheet.getLastColumn(), 6 + dateCols.length);
  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normalizedHeaders = headers.map(function(h) {
    return String(h).replace(/\\s+/g, " ").trim();
  });

  var rowValues = [];
  for (var cIdx = 0; cIdx < headers.length; cIdx++) {
    rowValues.push("");
  }

  var tsCol = findAnyHeaderIndex(normalizedHeaders, ["Timestamp", "Cap Masa", "Masa"], -1);
  var emailCol = findAnyHeaderIndex(normalizedHeaders, ["Email Address", "Email", "Emel", "Alamat Emel"], -1);
  var warningCol = findAnyHeaderIndex(normalizedHeaders, ["PERINGATAN PENTING", "PERINGATAN"], -1);
  var uniqCol = findAnyHeaderIndex(normalizedHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  var bilCol = findAnyHeaderIndex(normalizedHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID"], -1);
  var nameCol = findAnyHeaderIndex(normalizedHeaders, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var suratCol = findAnyHeaderIndex(normalizedHeaders, ["Surat Kelulusan", "Surat"], -1);

  var staffLookup = readMirrorStaffDirectory_(ss);
  var cleanNameKey = normalizeMirrorName_(payload.namaPemohon || "");
  var matchedStaff = staffLookup.byName[cleanNameKey];

  if (tsCol >= 0) {
    rowValues[tsCol] = payload.timestamp ? new Date(payload.timestamp) : new Date();
  }
  if (emailCol >= 0) {
    rowValues[emailCol] = payload.email || "";
  }
  if (warningCol >= 0) {
    rowValues[warningCol] = "FAHAM & DISAHKAN";
  }
  if (uniqCol >= 0) {
    rowValues[uniqCol] = (matchedStaff && matchedStaff.uniqId) ? matchedStaff.uniqId : (payload.uniqId || "");
  }
  if (bilCol >= 0 && matchedStaff && matchedStaff.bil) {
    rowValues[bilCol] = matchedStaff.bil;
  }
  if (nameCol >= 0) {
    rowValues[nameCol] = payload.namaPemohon || "";
  }
  if (suratCol >= 0) {
    rowValues[suratCol] = finalSuratValue || "";
  }

  for (var i = 0; i < dateCols.length; i++) {
    var colIdx = findHeaderIndex(normalizedHeaders, dateCols[i], -1);
    if (colIdx !== -1) {
      rowValues[colIdx] = orderedShifts[i] || "";
    }
  }

  var lastRow = sheet.getLastRow();
  var existingRowIndex = -1;
  if (lastRow >= 2 && nameCol >= 0 && payload.namaPemohon) {
    var names = sheet.getRange(2, nameCol + 1, lastRow - 1, 1).getValues();
    for (var r = 0; r < names.length; r++) {
      if (String(names[r][0]).trim().toUpperCase() === String(payload.namaPemohon).trim().toUpperCase()) {
        existingRowIndex = r + 2;
        break;
      }
    }
  }

  if (existingRowIndex !== -1) {
    sheet.getRange(existingRowIndex, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
}

function computeTextMd5Hex_(text) {
  var rawBytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, String(text || ""), Utilities.Charset.UTF_8);
  var hex = "";
  for (var i = 0; i < rawBytes.length; i++) {
    var b = rawBytes[i];
    if (b < 0) b += 256;
    var s = b.toString(16);
    if (s.length === 1) s = "0" + s;
    hex += s;
  }
  return hex;
}

function recordSheetDataUpdateEvent_(sheetName, rangeA1, summary, source) {
  try {
    var evt = {
      id: String(Date.now()) + "_" + Math.floor(Math.random() * 10000),
      timestamp: new Date().toISOString(),
      sheetName: String(sheetName || ""),
      rangeA1: String(rangeA1 || ""),
      summary: String(summary || ""),
      source: String(source || "Google Sheet")
    };
    PropertiesService.getScriptProperties().setProperty("PPP_U5_LAST_DATA_UPDATE", JSON.stringify(evt));
  } catch (err) {}
}

function getLastSheetDataUpdateEvent_() {
  try {
    var raw = PropertiesService.getScriptProperties().getProperty("PPP_U5_LAST_DATA_UPDATE");
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    if (parsed && parsed.id) return parsed;
  } catch (err) {}
  return null;
}

function buildSheetDataFingerprint_(sheet, includeRowDigests) {
  if (!sheet) {
    return { rowCount: 0, colCount: 0, dataHash: "NONE", contentHashNoTs: "NONE", rowDigests: [] };
  }
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { rowCount: 0, colCount: 0, dataHash: "EMPTY", contentHashNoTs: "EMPTY", rowDigests: [] };
  }

  var vals = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  var cellSep = String.fromCharCode(1);
  var rowSep = String.fromCharCode(2);

  var headers = vals[0] || [];
  var normHeaders = [];
  for (var h = 0; h < headers.length; h++) {
    normHeaders.push(String(headers[h] || "").replace(/\\s+/g, " ").trim().toUpperCase());
  }

  var tsIdx = findMirrorHeaderIdx_(normHeaders, ["TIMESTAMP", "CAP MASA", "MASA"], -1);
  var nameIdx = findMirrorHeaderIdx_(normHeaders, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF"], -1);
  var emailIdx = findMirrorHeaderIdx_(normHeaders, ["EMAIL ADDRESS", "EMAIL", "EMEL", "ALAMAT EMEL"], -1);

  var fullLines = [];
  var noTsLines = [];
  var rowDigests = [];
  var seenKeys = {};

  for (var r = 0; r < vals.length; r++) {
    var row = vals[r];
    var cleanCells = [];
    var noTsCells = [];
    for (var c = 0; c < row.length; c++) {
      var cellStr = String(row[c] === null || row[c] === undefined ? "" : row[c]).trim();
      cleanCells.push(cellStr);
      if (c !== tsIdx) {
        noTsCells.push(cellStr);
      }
    }
    var joinedRow = cleanCells.join(cellSep);
    fullLines.push(joinedRow);
    noTsLines.push(noTsCells.join(cellSep));

    if (includeRowDigests && r >= 1 && rowDigests.length < 250) {
      var nameVal = nameIdx >= 0 && nameIdx < cleanCells.length ? cleanCells[nameIdx] : "";
      var emailVal = emailIdx >= 0 && emailIdx < cleanCells.length ? cleanCells[emailIdx] : "";
      var fallbackLabel = "";
      for (var fc = 0; fc < cleanCells.length; fc++) {
        if (fc !== tsIdx && cleanCells[fc]) {
          fallbackLabel = cleanCells[fc];
          break;
        }
      }
      var displayLabel = nameVal || emailVal || fallbackLabel || ("Baris " + (r + 1));
      var baseKey = nameVal
        ? ("N:" + nameVal.replace(/\\s+/g, " ").trim().toUpperCase())
        : (emailVal ? ("E:" + emailVal.trim().toLowerCase()) : ("R:" + (r + 1)));
      if (seenKeys[baseKey]) {
        seenKeys[baseKey] += 1;
        baseKey = baseKey + "#" + seenKeys[baseKey];
      } else {
        seenKeys[baseKey] = 1;
      }
      rowDigests.push({
        rowNumber: r + 1,
        key: baseKey,
        label: displayLabel,
        hash: computeTextMd5Hex_(joinedRow).slice(0, 10)
      });
    }
  }

  return {
    rowCount: Math.max(0, lastRow - 1),
    colCount: lastCol,
    dataHash: computeTextMd5Hex_(fullLines.join(rowSep)).slice(0, 16),
    contentHashNoTs: computeTextMd5Hex_(noTsLines.join(rowSep)).slice(0, 16),
    rowDigests: rowDigests
  };
}

function gasGetSheetMonitorStatus(secondaryUrl, secondarySheetName, fallbackPrimaryUrl, tempohTugasan, firstDateHeader) {
  try {
    var savedCfg = null;
    try { savedCfg = readSettingsFromSheet(); } catch (cfgErr) {}

    var resolvedTempoh = String(tempohTugasan || "").trim();
    var resolvedFirstDate = String(firstDateHeader || "").trim();
    if (!resolvedTempoh && savedCfg && savedCfg.startDate && savedCfg.endDate) {
      resolvedTempoh = formatTempohFromIso(savedCfg.startDate, savedCfg.endDate);
      resolvedFirstDate = formatFirstDateHeaderFromIso(savedCfg.startDate);
    }

    var ss1 = getTargetSpreadsheet(fallbackPrimaryUrl || (savedCfg && savedCfg.recordSpreadsheetUrl) || "");
    var sheet1 = findTargetSheetForPeriod(ss1, resolvedTempoh, resolvedFirstDate, fallbackPrimaryUrl || "");
    if (!sheet1 && ss1) {
      var act = ss1.getActiveSheet();
      if (act && !isSystemSheetName(act.getName())) sheet1 = act;
    }

    var pTabs = ss1 ? ss1.getSheets().map(function(s) { return s.getName(); }).join("|") : "";
    var pFp = buildSheetDataFingerprint_(sheet1, true);
    var primaryInfo = {
      configured: true,
      accessible: Boolean(ss1),
      spreadsheetId: ss1 ? ss1.getId() : "",
      spreadsheetName: ss1 ? ss1.getName() : "",
      sheetName: sheet1 ? sheet1.getName() : "",
      sheetUrl: sheet1 ? buildSheetUrlWithGid(ss1, sheet1) : (ss1 ? ss1.getUrl() : ""),
      rowCount: pFp.rowCount,
      colCount: pFp.colCount,
      tabCount: ss1 ? ss1.getSheets().length : 0,
      dataHash: pFp.dataHash,
      contentHashNoTs: pFp.contentHashNoTs,
      rowDigests: pFp.rowDigests
    };

    var secUrl = String(secondaryUrl || (savedCfg && savedCfg.secondarySpreadsheetUrl) || DEFAULT_SECONDARY_SPREADSHEET_URL || "").trim();
    var secTab = String(secondarySheetName || (savedCfg && savedCfg.secondarySheetName) || DEFAULT_SECONDARY_SHEET_NAME || "").trim();
    var secConfigured = Boolean(secUrl || secTab);

    var secondaryInfo = {
      configured: secConfigured,
      accessible: false,
      spreadsheetId: "",
      spreadsheetName: "",
      sheetName: secTab || primaryInfo.sheetName,
      sheetUrl: secUrl || "",
      rowCount: 0,
      colCount: 0,
      tabCount: 0,
      dataHash: "",
      contentHashNoTs: "",
      rowDigests: [],
      errorMessage: ""
    };

    var sTabs = "";
    var sFp = { rowCount: 0, colCount: 0, dataHash: "", contentHashNoTs: "", rowDigests: [] };
    if (secConfigured) {
      try {
        var ss2 = ss1;
        if (secUrl) {
          var secId = extractSpreadsheetId(secUrl);
          if (!secId) throw new Error("Format URL Sheet Kedua tidak sah.");
          ss2 = SpreadsheetApp.openById(secId);
        }
        var sheet2 = secTab
          ? findSheetCaseInsensitive_(ss2, secTab)
          : findTargetSheetForPeriod(ss2, resolvedTempoh, resolvedFirstDate, secUrl);
        sTabs = ss2.getSheets().map(function(s) { return s.getName(); }).join("|");
        sFp = buildSheetDataFingerprint_(sheet2, true);
        secondaryInfo.accessible = true;
        secondaryInfo.spreadsheetId = ss2.getId();
        secondaryInfo.spreadsheetName = ss2.getName();
        secondaryInfo.sheetName = sheet2 ? sheet2.getName() : (secTab || (resolvedTempoh ? "TUGAS PPPU5 " + resolvedTempoh : ""));
        secondaryInfo.sheetUrl = sheet2 ? buildSheetUrlWithGid(ss2, sheet2) : ss2.getUrl();
        secondaryInfo.rowCount = sFp.rowCount;
        secondaryInfo.colCount = sFp.colCount;
        secondaryInfo.tabCount = ss2.getSheets().length;
        secondaryInfo.dataHash = sFp.dataHash;
        secondaryInfo.contentHashNoTs = sFp.contentHashNoTs;
        secondaryInfo.rowDigests = sFp.rowDigests;
      } catch (secErr) {
        secondaryInfo.accessible = false;
        secondaryInfo.errorMessage = secErr ? secErr.toString() : "Tiada akses ke Sheet Kedua.";
      }
    }

    var dirSheet = ss1 ? findStaffDirectorySheet(ss1) : null;
    var dirFp = buildSheetDataFingerprint_(dirSheet, false);
    var staffDirectoryInfo = {
      sheetName: dirSheet ? dirSheet.getName() : STAFF_DIRECTORY_SHEET_NAME,
      rowCount: dirFp.rowCount,
      dataHash: dirFp.dataHash
    };

    var mirrorName = String(MIRROR_SHEET_NAME || "").trim();
    var mirrorRows = 0;
    var mirrorDataHash = "";
    if (mirrorName && ss1) {
      var mSh = findSheetCaseInsensitive_(ss1, mirrorName);
      if (mSh) {
        var mFp = buildSheetDataFingerprint_(mSh, false);
        mirrorRows = mFp.rowCount;
        mirrorDataHash = mFp.dataHash;
      }
    }

    var rowDiff = Boolean(
      secConfigured &&
      secondaryInfo.accessible &&
      (primaryInfo.rowCount !== secondaryInfo.rowCount)
    );
    var contentDiff = Boolean(
      secConfigured &&
      secondaryInfo.accessible &&
      primaryInfo.contentHashNoTs &&
      secondaryInfo.contentHashNoTs &&
      (primaryInfo.contentHashNoTs !== secondaryInfo.contentHashNoTs)
    );
    var syncDiff = Boolean(rowDiff || contentDiff);
    var syncDiffType = (rowDiff && contentDiff)
      ? "both"
      : (rowDiff ? "rows" : (contentDiff ? "content" : "none"));

    var lastDataUpdate = getLastSheetDataUpdateEvent_();

    var signature = [
      primaryInfo.spreadsheetId,
      primaryInfo.sheetName,
      primaryInfo.rowCount,
      primaryInfo.colCount,
      primaryInfo.dataHash,
      pTabs,
      secondaryInfo.spreadsheetId,
      secondaryInfo.sheetName,
      secondaryInfo.rowCount,
      secondaryInfo.colCount,
      secondaryInfo.dataHash,
      secondaryInfo.accessible ? "1" : "0",
      sTabs,
      staffDirectoryInfo.rowCount,
      staffDirectoryInfo.dataHash,
      mirrorName,
      mirrorRows,
      mirrorDataHash,
      lastDataUpdate ? lastDataUpdate.id : ""
    ].join("::");

    return {
      status: "ok",
      checkedAt: new Date().toISOString(),
      signature: signature,
      tempohTugasan: resolvedTempoh,
      syncDiff: syncDiff,
      syncDiffType: syncDiffType,
      primary: primaryInfo,
      secondary: secondaryInfo,
      staffDirectory: staffDirectoryInfo,
      mirrorSheetName: mirrorName,
      mirrorRowCount: mirrorRows,
      mirrorDataHash: mirrorDataHash,
      lastDataUpdate: lastDataUpdate
    };
  } catch (err) {
    return {
      status: "error",
      message: err ? err.toString() : "Gagal memantau perubahan Google Sheet."
    };
  }
}

function gasSyncPrimaryToSecondary(secondaryUrl, secondarySheetName, fallbackPrimaryUrl, tempohTugasan, firstDateHeader) {
  try {
    var savedCfg = null;
    try { savedCfg = readSettingsFromSheet(); } catch (cfgErr) {}

    var resolvedTempoh = String(tempohTugasan || "").trim();
    var resolvedFirstDate = String(firstDateHeader || "").trim();
    if (!resolvedTempoh && savedCfg && savedCfg.startDate && savedCfg.endDate) {
      resolvedTempoh = formatTempohFromIso(savedCfg.startDate, savedCfg.endDate);
      resolvedFirstDate = formatFirstDateHeaderFromIso(savedCfg.startDate);
    }

    var ss1 = getTargetSpreadsheet(fallbackPrimaryUrl || (savedCfg && savedCfg.recordSpreadsheetUrl) || "");
    var sheet1 = findTargetSheetForPeriod(ss1, resolvedTempoh, resolvedFirstDate, fallbackPrimaryUrl || "");
    if (!sheet1) {
      return { status: "error", message: "Helaian Sheet Utama bagi tempoh aktif tidak dijumpai." };
    }

    var secUrl = String(secondaryUrl || (savedCfg && savedCfg.secondarySpreadsheetUrl) || DEFAULT_SECONDARY_SPREADSHEET_URL || "").trim();
    var secTab = String(secondarySheetName || (savedCfg && savedCfg.secondarySheetName) || DEFAULT_SECONDARY_SHEET_NAME || "").trim();
    if (!secUrl && !secTab) {
      return { status: "error", message: "Pautan Sheet Kedua atau Nama Tab Sheet Kedua belum diisi." };
    }

    var ss2 = ss1;
    if (secUrl) {
      var secId = extractSpreadsheetId(secUrl);
      if (!secId) {
        return { status: "error", message: "Format URL Google Sheet Kedua tidak sah." };
      }
      ss2 = SpreadsheetApp.openById(secId);
    }

    var targetSheet2Name = secTab || sheet1.getName();
    var sheet2 = findSheetCaseInsensitive_(ss2, targetSheet2Name);
    if (!sheet2) {
      sheet2 = ss2.insertSheet(targetSheet2Name);
    }
    if (ss2.getId() === ss1.getId() && sheet2.getSheetId() === sheet1.getSheetId()) {
      return { status: "error", message: "Sheet Kedua tidak boleh merujuk kepada tab yang sama dengan Sheet Utama." };
    }

    var lastRow = Math.max(1, sheet1.getLastRow());
    var lastCol = Math.max(1, sheet1.getLastColumn());
    var allValues = sheet1.getRange(1, 1, lastRow, lastCol).getValues();

    sheet2.clearContents();
    sheet2.getRange(1, 1, lastRow, lastCol).setValues(allValues);
    sheet2.getRange(1, 1, 1, lastCol)
      .setFontWeight("bold")
      .setBackground("#0288d1")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    sheet2.setFrozenRows(1);
    sortTargetSheetByUniqId_(sheet2, ss2);

    // Salin juga direktori ROSTER NAMA jika berlainan fail spreadsheet
    if (ss2.getId() !== ss1.getId()) {
      try {
        var dir1 = findStaffDirectorySheet(ss1);
        if (dir1 && dir1.getLastRow() >= 1) {
          var dir2 = getOrCreateStaffDirectorySheet(ss2);
          var dRows = dir1.getLastRow();
          var dCols = Math.max(3, dir1.getLastColumn());
          var dVals = dir1.getRange(1, 1, dRows, dCols).getValues();
          dir2.clearContents();
          dir2.getRange(1, 1, dRows, dCols).setValues(dVals);
          dir2.getRange(1, 1, 1, dCols).setFontWeight("bold").setBackground("#0288d1").setFontColor("#ffffff").setHorizontalAlignment("center");
          dir2.setFrozenRows(1);
        }
      } catch (dirSyncErr) {}
    }

    var rowCount = Math.max(0, lastRow - 1);
    recordSheetDataUpdateEvent_(
      sheet2.getName(),
      "",
      rowCount + " rekod disegerakkan sama daripada '" + sheet1.getName() + "' ke '" + sheet2.getName() + "'.",
      "Segerak Dual Sheet"
    );
    return {
      status: "ok",
      primarySheetName: sheet1.getName(),
      secondarySheetName: sheet2.getName(),
      secondarySheetUrl: buildSheetUrlWithGid(ss2, sheet2),
      syncedRows: rowCount,
      message: "Berjaya menyalin " + rowCount + " rekod yang sama daripada '" + sheet1.getName() + "' ke Sheet Kedua ('" + sheet2.getName() + "')."
    };
  } catch (err) {
    return {
      status: "error",
      message: err ? err.toString() : "Gagal menyegerakkan data ke Sheet Kedua."
    };
  }
}
`;

export const MIRROR_SETUP_STEPS = [
  {
    step: 1,
    title: 'Namakan Helaian (Tab) Mirror di Google Sheets',
    detail:
      'Cipta atau pilih tab helaian Mirror sedia ada di Google Sheets anda dan namakan mengikut pilihan anda (contoh: MIRROR JADUAL).',
  },
  {
    step: 2,
    title: 'Isi Pemboleh Ubah MIRROR_SHEET_NAME Secara Manual',
    detail:
      'Di bahagian atas kod Apps Script (dibiarkan kosong "" secara lalai), isi nama tepat sheet Mirror anda pada baris: var MIRROR_SHEET_NAME = "NAMA_SHEET_ANDA";',
  },
  {
    step: 3,
    title: 'Jana UNIQ ID (PPP00 + NOID) daripada Senarai Nama',
    detail:
      'Pilih fungsi janaUniqIdDariListNama di Apps Script Editor → klik Run. Skrip akan menjana format "PPP00" + NOID (cth: PPP001, PPP002...) di helaian ROSTER NAMA.',
  },
  {
    step: 4,
    title: 'Jalankan Mirror Sheet & Susun Ikut UNIQ ID',
    detail:
      'Pilih fungsi syncMirrorSheetByUniqId → klik Run untuk menyalin data ke sheet Mirror yang sudah dinamakan, disusun mengikut urutan semula jadi UNIQ ID.',
  },
  {
    step: 5,
    title: 'Aktifkan Auto-Mirror Trigger (Pilihan)',
    detail:
      'Jalankan setupAutoMirrorTrigger sekali sahaja supaya sheet Mirror dikemaskini automatik apabila data diedit (atau automatik setiap kali borang dihantar melalui Code.gs).',
  },
] as const;

export const MIRROR_GAS_CODE = `/**
 * GOOGLE APPS SCRIPT KHAS: MIRROR SHEET & JANA UNIQ ID ("PPP00" + NOID)
 * Simpan juga di dalam projek: /gas/MirrorSheet.gs & /docs/MIRROR_SHEET_GUIDE.md
 */

// ============================================================================
// >>> [TUKAR DI SINI] NAMA SHEET MIRROR (DIKOSONGKAN — ISI MANUAL) <<<
// Sila isi NAMA SHEET MIRROR yang anda sudah namakan di Google Sheets.
// Contoh: var MIRROR_SHEET_NAME = "MIRROR JADUAL";
// ============================================================================
var MIRROR_SHEET_NAME = "";

// >>> [PILIHAN] Biarkan "" untuk auto-kesan helaian TUGAS PPPU5 terkini <<<
var MIRROR_SOURCE_SHEET_NAME = "";
var MIRROR_STAFF_LIST_SHEET_NAME = "ROSTER NAMA";
var MIRROR_INCLUDE_UNSUBMITTED_STAFF = true;

function janaUniqIdDariListNama(customSheetName) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var targetName = String(customSheetName || MIRROR_STAFF_LIST_SHEET_NAME || "").trim();
  var sheet = findSheetCaseInsensitive_(ss, targetName) || ss.getActiveSheet();
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(1, sheet.getLastColumn());
  if (lastRow < 2) return { status: "empty", totalGenerated: 0 };

  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var normHeaders = headers.map(function(h) { return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase(); });
  var noColIdx = findMirrorHeaderIdx_(normHeaders, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID", "ID"], -1);
  var nameColIdx = findMirrorHeaderIdx_(normHeaders, ["NAMA", "NAMA PENUH", "NAMA PEMOHON", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var uniqColIdx = findMirrorHeaderIdx_(normHeaders, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  if (nameColIdx === -1) throw new Error("Lajur pengepala 'NAMA' tidak dijumpai dalam helaian '" + sheet.getName() + "'.");

  if (uniqColIdx === -1) {
    uniqColIdx = lastCol;
    sheet.getRange(1, uniqColIdx + 1).setValue("UNIQ ID").setFontWeight("bold").setBackground("#0288d1").setFontColor("#ffffff").setHorizontalAlignment("center");
  }

  var rows = sheet.getRange(2, 1, lastRow - 1, Math.max(lastCol, uniqColIdx + 1)).getDisplayValues();
  var output = [];
  var seqNo = 1;
  var count = 0;
  for (var i = 0; i < rows.length; i++) {
    if (!String(rows[i][nameColIdx] || "").trim()) { output.push([""]); continue; }
    var rawNoId = noColIdx !== -1 ? String(rows[i][noColIdx] || "").trim() : "";
    var noId = rawNoId !== "" ? rawNoId : String(seqNo);
    output.push(["PPP00" + noId]);
    seqNo++;
    count++;
  }
  var rng = sheet.getRange(2, uniqColIdx + 1, output.length, 1);
  rng.setNumberFormat("@");
  rng.setValues(output);
  return { status: "ok", sheetName: sheet.getName(), totalGenerated: count };
}

function syncMirrorSheetByUniqId(ssParam, sourceSheetParam) {
  var ss = ssParam || SpreadsheetApp.getActiveSpreadsheet();
  var targetMirrorName = String(MIRROR_SHEET_NAME || "").trim();
  if (!targetMirrorName) {
    var msg = 'Nama sheet Mirror belum diisi! Sila isi var MIRROR_SHEET_NAME = "NAMA_SHEET_ANDA"; di dalam kod.';
    notifyMirrorUser_(msg);
    return { status: "error", message: msg };
  }
  var mirrorSheet = findSheetCaseInsensitive_(ss, targetMirrorName);
  if (!mirrorSheet) {
    var errMsg = "Sheet Mirror '" + targetMirrorName + "' tidak dijumpai. Pastikan tab helaian sudah dinamakan dengan tepat.";
    notifyMirrorUser_(errMsg);
    return { status: "error", message: errMsg };
  }
  var sourceSheet = resolveMirrorSourceSheet_(ss, sourceSheetParam, targetMirrorName);
  if (!sourceSheet || sourceSheet.getSheetId() === mirrorSheet.getSheetId()) {
    notifyMirrorUser_("Helaian sumber jadual tugas tidak dijumpai atau sama dengan sheet Mirror.");
    return { status: "error" };
  }

  var staffInfo = readMirrorStaffDirectory_(ss);
  var srcLastCol = Math.max(1, sourceSheet.getLastColumn());
  var srcLastRow = sourceSheet.getLastRow();
  var srcHeaders = sourceSheet.getRange(1, 1, 1, srcLastCol).getDisplayValues()[0];
  var normSrc = srcHeaders.map(function(h) { return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase(); });
  var srcUniqIdx = findMirrorHeaderIdx_(normSrc, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  var srcBilIdx = findMirrorHeaderIdx_(normSrc, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID"], -1);
  var srcNameIdx = findMirrorHeaderIdx_(normSrc, ["NAMA PEMOHON", "NAMA PENUH", "NAMA", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var srcEmailIdx = findMirrorHeaderIdx_(normSrc, ["EMAIL ADDRESS", "EMAIL", "EMEL", "ALAMAT EMEL"], -1);

  var byName = {};
  var extras = [];
  if (srcLastRow >= 2) {
    var srcVals = sourceSheet.getRange(2, 1, srcLastRow - 1, srcLastCol).getDisplayValues();
    for (var r = 0; r < srcVals.length; r++) {
      var rName = srcNameIdx >= 0 ? normalizeMirrorName_(srcVals[r][srcNameIdx]) : "";
      var rUniq = srcUniqIdx >= 0 ? String(srcVals[r][srcUniqIdx] || "").trim().toUpperCase() : "";
      var rBil = srcBilIdx >= 0 ? String(srcVals[r][srcBilIdx] || "").trim() : "";
      if (!rName && !rUniq) continue;
      if (rName && !byName[rName]) byName[rName] = { rawRow: srcVals[r], nameUpper: rName, sourceUniqId: rUniq, sourceBil: rBil };
      else extras.push({ rawRow: srcVals[r], nameUpper: rName, sourceUniqId: rUniq, sourceBil: rBil });
    }
  }

  var prepend = srcUniqIdx === -1;
  var mirrorHeaders = prepend ? ["UNIQ ID"].concat(srcHeaders) : srcHeaders.slice();
  var combined = [];
  var matched = {};

  if (MIRROR_INCLUDE_UNSUBMITTED_STAFF && staffInfo.list.length > 0) {
    for (var s = 0; s < staffInfo.list.length; s++) {
      var st = staffInfo.list[s];
      var m = st.nameUpper ? byName[st.nameUpper] : null;
      if (m) matched[st.nameUpper] = true;
      var uId = st.uniqId || (m ? m.sourceUniqId : "") || "";
      var bVal = (m && m.sourceBil) ? m.sourceBil : (st.bil || "");
      var base = m ? m.rawRow.slice() : createEmptyArray_(srcHeaders.length);
      if (!m) {
        if (srcNameIdx >= 0 && srcNameIdx < base.length) base[srcNameIdx] = st.namaAsal || st.nameUpper;
        if (srcEmailIdx >= 0 && srcEmailIdx < base.length && st.email) base[srcEmailIdx] = st.email;
        if (srcBilIdx >= 0 && srcBilIdx < base.length && bVal !== "") base[srcBilIdx] = bVal;
      }
      combined.push({ uniqId: uId, bil: bVal, nameUpper: st.nameUpper, values: prepend ? [uId].concat(base) : setRowUniqValue_(base, srcUniqIdx, uId) });
    }
  }

  Object.keys(byName).forEach(function(k) {
    if (matched[k]) return;
    var rec = byName[k];
    var sm = staffInfo.byName[k] || (rec.sourceUniqId ? staffInfo.byUniqId[rec.sourceUniqId] : null);
    var u = (sm && sm.uniqId) || rec.sourceUniqId || "";
    var b = rec.sourceBil || (sm && sm.bil) || "";
    combined.push({ uniqId: u, bil: b, nameUpper: k, values: prepend ? [u].concat(rec.rawRow) : setRowUniqValue_(rec.rawRow.slice(), srcUniqIdx, u) });
  });

  for (var ex = 0; ex < extras.length; ex++) {
    var er = extras[ex];
    var es = (er.nameUpper ? staffInfo.byName[er.nameUpper] : null) || (er.sourceUniqId ? staffInfo.byUniqId[er.sourceUniqId] : null);
    var eu = (es && es.uniqId) || er.sourceUniqId || "";
    var eb = er.sourceBil || (es && es.bil) || "";
    combined.push({ uniqId: eu, bil: eb, nameUpper: er.nameUpper, values: prepend ? [eu].concat(er.rawRow) : setRowUniqValue_(er.rawRow.slice(), srcUniqIdx, eu) });
  }

  combined.sort(function(a, b) { return compareByUniqBilName_(a.uniqId, b.uniqId, a.bil, b.bil, a.nameUpper, b.nameUpper); });
  var out = [mirrorHeaders].concat(combined.map(function(x) { return x.values; }));
  mirrorSheet.clearContents();
  mirrorSheet.getRange(1, prepend ? 1 : (srcUniqIdx + 1), out.length, 1).setNumberFormat("@");
  mirrorSheet.getRange(1, 1, out.length, mirrorHeaders.length).setValues(out);
  mirrorSheet.getRange(1, 1, 1, mirrorHeaders.length).setFontWeight("bold").setBackground("#0288d1").setFontColor("#ffffff").setHorizontalAlignment("center");
  mirrorSheet.setFrozenRows(1);
  return { status: "ok", mirrorSheetName: mirrorSheet.getName(), totalRows: combined.length };
}

function onEditMirrorAutoSync(e) {
  try {
    var m = String(MIRROR_SHEET_NAME || "").trim();
    if (!m) return;
    var sh = e && e.range ? e.range.getSheet() : null;
    if (sh && sh.getName().trim().toUpperCase() === m.toUpperCase()) return;
    syncMirrorSheetByUniqId((e && e.source) ? e.source : SpreadsheetApp.getActiveSpreadsheet(), null);
  } catch (err) {}
}

function setupAutoMirrorTrigger() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === "onEditMirrorAutoSync") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("onEditMirrorAutoSync").forSpreadsheet(ss).onEdit().create();
  notifyMirrorUser_("Trigger Auto-Mirror berjaya diaktifkan!");
}

function onOpen() {
  try {
    SpreadsheetApp.getUi().createMenu("Menu Mirror PPP U5")
      .addItem("1. Jana UNIQ ID (PPP00+NOID)", "janaUniqIdDariListNama")
      .addItem("2. Kemaskini Sheet Mirror Sekarang", "syncMirrorSheetByUniqId")
      .addItem("3. Aktifkan Auto-Mirror Trigger", "setupAutoMirrorTrigger")
      .addToUi();
  } catch (e) {}
}

function findSheetCaseInsensitive_(ss, name) {
  if (!ss || !name) return null;
  var exact = ss.getSheetByName(name);
  if (exact) return exact;
  var up = String(name).trim().toUpperCase();
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) if (String(sheets[i].getName() || "").trim().toUpperCase() === up) return sheets[i];
  return null;
}
function findMirrorHeaderIdx_(h, cands, fb) {
  for (var c = 0; c < cands.length; c++) {
    var t = String(cands[c]).replace(/\\s+/g, " ").trim().toUpperCase();
    for (var i = 0; i < h.length; i++) if (h[i] === t) return i;
  }
  return fb;
}
function normalizeMirrorName_(v) { return String(v || "").replace(/\\s+/g, " ").trim().toUpperCase(); }
function resolveMirrorSourceSheet_(ss, srcParam, mirrorName) {
  if (srcParam && srcParam.getName().trim().toUpperCase() !== mirrorName.toUpperCase()) return srcParam;
  if (String(MIRROR_SOURCE_SHEET_NAME || "").trim()) return findSheetCaseInsensitive_(ss, MIRROR_SOURCE_SHEET_NAME.trim());
  var mUp = mirrorName.toUpperCase(), sUp = String(MIRROR_STAFF_LIST_SHEET_NAME || "").trim().toUpperCase();
  try {
    var act = ss.getActiveSheet();
    if (act) {
      var aUp = act.getName().trim().toUpperCase();
      if (aUp !== mUp && aUp !== "SETTINGS" && aUp !== sUp && aUp.indexOf("TUGAS PPPU5") === 0) return act;
    }
  } catch (e) {}
  var last = null;
  ss.getSheets().forEach(function(sh) {
    var u = sh.getName().trim().toUpperCase();
    if (u !== mUp && u !== "SETTINGS" && u !== sUp && u.indexOf("TUGAS PPPU5") === 0) last = sh;
  });
  return last;
}
function readMirrorStaffDirectory_(ss) {
  var list = [], byName = {}, byUniqId = {};
  var sh = null;
  try {
    var all = ss.getSheets();
    for (var k = 0; k < all.length; k++) {
      if (all[k].getSheetId() === 508352913) { sh = all[k]; break; }
    }
  } catch (e) {}
  if (!sh) {
    sh = findSheetCaseInsensitive_(ss, MIRROR_STAFF_LIST_SHEET_NAME) || findSheetCaseInsensitive_(ss, "ROSTER NAMA");
  }
  if (!sh || sh.getLastRow() < 2) return { list: list, byName: byName, byUniqId: byUniqId };
  var lc = Math.max(1, sh.getLastColumn());
  var norm = sh.getRange(1, 1, 1, lc).getDisplayValues()[0].map(function(h) { return String(h || "").replace(/\\s+/g, " ").trim().toUpperCase(); });
  var uIdx = findMirrorHeaderIdx_(norm, ["UNIQ ID", "UNIQ_ID", "UNIQUE ID", "UNIQID", "ID UNIK"], -1);
  var noIdx = findMirrorHeaderIdx_(norm, ["BIL", "BIL.", "NO", "NO.", "NO ID", "NO. ID", "NOID", "ID"], -1);
  var nIdx = findMirrorHeaderIdx_(norm, ["NAMA", "NAMA PENUH", "NAMA PEMOHON", "NAMA PPP", "NAMA STAFF", "NAMA STAF", "NAMA ANGGOTA"], -1);
  var eIdx = findMirrorHeaderIdx_(norm, ["EMAIL", "EMAIL ADDRESS", "EMEL", "ALAMAT EMEL"], -1);
  if (nIdx === -1) return { list: list, byName: byName, byUniqId: byUniqId };
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, lc).getDisplayValues();
  var seq = 1;
  for (var i = 0; i < rows.length; i++) {
    var rawN = String(rows[i][nIdx] || "").trim(), upN = normalizeMirrorName_(rawN);
    if (!upN) continue;
    var rawU = uIdx !== -1 ? String(rows[i][uIdx] || "").trim().toUpperCase() : "";
    var rawNo = noIdx !== -1 ? String(rows[i][noIdx] || "").trim() : "";
    var uVal = rawU || ("PPP00" + (rawNo !== "" ? rawNo : String(seq)));
    var obj = { uniqId: uVal, bil: rawNo, namaAsal: rawN, nameUpper: upN, email: eIdx !== -1 && eIdx < lc ? String(rows[i][eIdx] || "").trim() : "" };
    list.push(obj); byName[upN] = obj;
    if (uVal) byUniqId[uVal] = obj;
    seq++;
  }
  list.sort(function(a, b) { return compareByUniqBilName_(a.uniqId, b.uniqId, a.bil, b.bil, a.nameUpper, b.nameUpper); });
  return { list: list, byName: byName, byUniqId: byUniqId };
}
function compareNaturalNumericText_(a, b) {
  var aS = String(a || "").trim().toUpperCase(), bS = String(b || "").trim().toUpperCase();
  if (!aS && !bS) return 0;
  if (!aS) return 1; if (!bS) return -1;
  var aN = aS.match(/^0*(\\d+)$/), bN = bS.match(/^0*(\\d+)$/);
  if (aN && bN) { var dn = parseInt(aN[1], 10) - parseInt(bN[1], 10); if (dn !== 0) return dn; }
  var aM = aS.match(/^([A-Z]+?)0*(\\d+)$/), bM = bS.match(/^([A-Z]+?)0*(\\d+)$/);
  if (aM && bM && aM[1] === bM[1]) { var d = parseInt(aM[2], 10) - parseInt(bM[2], 10); if (d !== 0) return d; }
  if (aS.indexOf("PPP00") === 0 && bS.indexOf("PPP00") === 0) {
    var aT = Number(aS.slice(5)), bT = Number(bS.slice(5));
    if (!isNaN(aT) && !isNaN(bT) && aT !== bT) return aT - bT;
  }
  return aS.localeCompare(bS);
}
function compareByUniqBilName_(uA, uB, bA, bB, nA, nB) {
  var uc = compareNaturalNumericText_(uA, uB); if (uc !== 0) return uc;
  var bc = compareNaturalNumericText_(bA, bB); if (bc !== 0) return bc;
  return String(nA || "").localeCompare(String(nB || ""));
}
function compareUniqIdNatural_(a, b, nA, nB) { return compareByUniqBilName_(a, b, "", "", nA, nB); }
function createEmptyArray_(len) { var a = []; for (var i = 0; i < len; i++) a.push(""); return a; }
function setRowUniqValue_(r, idx, v) { if (idx >= 0 && idx < r.length) r[idx] = v; return r; }
function notifyMirrorUser_(m) { Logger.log(m); try { SpreadsheetApp.getUi().alert(m); } catch (e) {} }
`;

export function buildGasCode(approvalFolderUrl?: string): string {
  const cleanFolder = (approvalFolderUrl || '').trim().replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  if (!cleanFolder) return UPDATED_GAS_CODE;
  return UPDATED_GAS_CODE.replace(
    /var DEFAULT_APPROVAL_FOLDER_URL = ".*?";/,
    `var DEFAULT_APPROVAL_FOLDER_URL = "${cleanFolder}";`
  );
}

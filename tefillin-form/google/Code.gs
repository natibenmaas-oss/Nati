/**
 * לוח הנחת תפילין – הכיתה
 *
 * Google Form for parents → one sorted sheet → events in Google Calendar.
 * Paste into the spreadsheet (Extensions → Apps Script), save, and run `setup` once.
 */

var FORM_TITLE = "תשאול הנחת תפילין ובר מצווה";
var CALENDAR_NAME = "הנחת תפילין – הכיתה";
var TABLE_SHEET = "לוח הנחת תפילין";
var Q_NAME = "שם התלמיד";
var Q_BM = "תאריך הבר מצווה (לועזי)";
var REMIND_DAYS_BEFORE = 7;

var PARENT_TEXT =
  "הורים יקרים,\n" +
  "אני עושה רשימה מסודרת של זמני הנחת תפילין של כל תלמידי הכיתה, כדי שנדע להיערך עם זמני הלימודים וגם שזה יהיה ברור לכולם.\n\n" +
  "טקס הנחת התפילין נעשה בת\"ת. לא ניתן להזמין חברים לבית הכנסת – רק בת\"ת.\n\n" +
  "תאריך הנחת התפילין הוא חודשיים בדיוק לפני הבר מצווה, והוא יחושב אוטומטית לפי התאריך שתמלאו.";

var TABLE_HEADERS = [
  "#", "שם התלמיד",
  "הנחת תפילין – עברי", "יום בשבוע", "הנחת תפילין – לועזי",
  "בר מצווה – עברי", "בר מצווה – לועזי", "הערות"
];

var WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

// ---------- setup & menu ----------

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var props = PropertiesService.getDocumentProperties();

  var form;
  if (props.getProperty("formId")) {
    form = FormApp.openById(props.getProperty("formId"));
  } else {
    form = FormApp.create(FORM_TITLE);
    form.setDescription(PARENT_TEXT);
    form.addTextItem().setTitle(Q_NAME).setRequired(true);
    form.addDateItem().setTitle(Q_BM)
      .setHelpText("היום שבו הבן מגיע לגיל 13 לפי התאריך העברי.")
      .setRequired(true);
    form.setConfirmationMessage("תודה! הפרטים נקלטו ותאריך הנחת התפילין נכנס ללוח הכיתה.");
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    props.setProperty("formId", form.getId());
  }

  getCalendar_();

  var hasTrigger = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === "onFormSubmit";
  });
  if (!hasTrigger) ScriptApp.newTrigger("onFormSubmit").forSpreadsheet(ss).onFormSubmit().create();

  SpreadsheetApp.flush();
  rebuild();

  var url = form.getPublishedUrl();
  var sheet = ss.getSheetByName(TABLE_SHEET);
  sheet.getRange("J1").setValue("קישור לשאלון להורים:");
  sheet.getRange("J2").setValue(url);
  SpreadsheetApp.getUi().alert("הכול מוכן.\n\nהקישור לשאלון להורים (מופיע גם בגיליון, בתא J2):\n" + url);
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu("תפילין")
    .addItem("רענון הלוח והיומן", "rebuild")
    .addItem("הגדרה ראשונית", "setup")
    .addToUi();
}

function onFormSubmit() {
  rebuild();
}

// ---------- build the table and sync the calendar ----------

function rebuild() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var tz = ss.getSpreadsheetTimeZone();
  var students = readResponses_(ss, tz);

  var rows = students.map(function (s) {
    var tf = twoHebrewMonthsBefore_(s.bm);
    return { name: s.name, bm: s.bm, tf: tf };
  }).sort(function (a, b) { return a.tf - b.tf || a.name.localeCompare(b.name, "he"); });

  writeTable_(ss, rows);
  syncCalendar_(rows, tz);
}

function readResponses_(ss, tz) {
  var byName = {};
  ss.getSheets().forEach(function (sh) {
    var url = sh.getFormUrl && sh.getFormUrl();
    if (!url) return;
    var values = sh.getDataRange().getValues();
    if (values.length < 2) return;
    var head = values[0].map(String);
    var iName = head.indexOf(Q_NAME), iBm = head.indexOf(Q_BM);
    if (iName < 0 || iBm < 0) return;
    for (var r = 1; r < values.length; r++) {
      var name = String(values[r][iName] || "").trim();
      var bm = values[r][iBm];
      if (!name || !(bm instanceof Date)) continue;
      var ymd = Utilities.formatDate(bm, tz, "yyyy-MM-dd").split("-").map(Number);
      // A later answer for the same name replaces the earlier one.
      byName[name] = { name: name, bm: Date.UTC(ymd[0], ymd[1] - 1, ymd[2]) / 86400000 };
    }
  });
  return Object.keys(byName).map(function (k) { return byName[k]; });
}

function writeTable_(ss, rows) {
  var sheet = ss.getSheetByName(TABLE_SHEET) || ss.insertSheet(TABLE_SHEET, 0);
  sheet.setRightToLeft(true);
  sheet.getRange(1, 1, Math.max(sheet.getMaxRows(), 2), TABLE_HEADERS.length).clearContent();

  var data = [TABLE_HEADERS].concat(rows.map(function (r, i) {
    var tfDate = dayNumToDate_(r.tf), bmDate = dayNumToDate_(r.bm);
    var note = tfDate.getUTCDay() === 6 ? "חל בשבת – לתאם מועד אחר" : "";
    return [
      i + 1, r.name,
      hebString_(r.tf), WEEKDAYS[tfDate.getUTCDay()], gregString_(r.tf),
      hebString_(r.bm), gregString_(r.bm), note
    ];
  }));
  sheet.getRange(1, 1, data.length, TABLE_HEADERS.length).setValues(data);
  sheet.getRange(1, 1, 1, TABLE_HEADERS.length).setFontWeight("bold").setBackground("#e6eaf4");
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, TABLE_HEADERS.length);
}

function syncCalendar_(rows, tz) {
  var cal = getCalendar_();
  var props = PropertiesService.getDocumentProperties();
  var map = JSON.parse(props.getProperty("events") || "{}");
  var seen = {};

  rows.forEach(function (r) {
    var parts = gregParts_(r.tf);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    var title = "הנחת תפילין – " + r.name;
    var desc = "הנחת תפילין: " + hebString_(r.tf) + "\n" +
      "בר מצווה: " + hebString_(r.bm) + " (" + gregString_(r.bm) + ")\n" +
      "הטקס בת\"ת. לא מזמינים חברים לבית הכנסת – רק בת\"ת.";
    var ev = map[r.name] ? cal.getEventById(map[r.name]) : null;
    if (ev) {
      ev.setTitle(title);
      ev.setDescription(desc);
      ev.setAllDayDate(date);
    } else {
      ev = cal.createAllDayEvent(title, date, { description: desc });
      ev.removeAllReminders();
      ev.addPopupReminder(REMIND_DAYS_BEFORE * 24 * 60);
      map[r.name] = ev.getId();
    }
    seen[r.name] = true;
  });

  Object.keys(map).forEach(function (name) {
    if (seen[name]) return;
    var old = cal.getEventById(map[name]);
    if (old) old.deleteEvent();
    delete map[name];
  });
  props.setProperty("events", JSON.stringify(map));
}

function getCalendar_() {
  var props = PropertiesService.getDocumentProperties();
  var id = props.getProperty("calendarId");
  var cal = id ? CalendarApp.getCalendarById(id) : null;
  if (!cal) {
    cal = CalendarApp.createCalendar(CALENDAR_NAME, { timeZone: Session.getScriptTimeZone() });
    props.setProperty("calendarId", cal.getId());
  }
  return cal;
}

// ---------- dates ----------

function dayNumToDate_(n) { return new Date(n * 86400000); }
function gregParts_(n) { var d = dayNumToDate_(n); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; }
function gregString_(n) { var p = gregParts_(n); return p[2] + "." + p[1] + "." + p[0]; }

// Hebrew calendar arithmetic (no external services). Day numbers are days since 1970-01-01 (UTC).

var HEB_EPOCH_OFFSET = 0;

function hebLeap_(y) { return ((7 * y + 1) % 19) < 7; }

// Days from the epoch to 1 Tishrei of year y, before the postponement rules.
function hebElapsed_(y) {
  var m = Math.floor((235 * y - 234) / 19);
  var parts = 12084 + 13753 * m;
  var day = m * 29 + Math.floor(parts / 25920);
  if ((3 * (day + 1)) % 7 < 3) day++;
  return day;
}

function hebYearDelay_(y) {
  var ny0 = hebElapsed_(y - 1), ny1 = hebElapsed_(y), ny2 = hebElapsed_(y + 1);
  if (ny2 - ny1 === 356) return 2;
  if (ny1 - ny0 === 382) return 1;
  return 0;
}

function hebNewYear_(y) { return HEB_EPOCH_OFFSET + hebElapsed_(y) + hebYearDelay_(y); }
function hebYearLength_(y) { return hebNewYear_(y + 1) - hebNewYear_(y); }

// 1 Tishrei 5787 = 12 Sep 2026
HEB_EPOCH_OFFSET = Date.UTC(2026, 8, 12) / 86400000 - hebNewYear_(5787);

// Months of year y in order from Tishrei: [name, length]
function hebMonths_(y) {
  var len = hebYearLength_(y);
  var cheshvan = (len % 10 === 5) ? 30 : 29;
  var kislev = (len % 10 === 3) ? 29 : 30;
  var list = [["תשרי", 30], ["חשוון", cheshvan], ["כסלו", kislev], ["טבת", 29], ["שבט", 30]];
  if (hebLeap_(y)) list.push(["אדר א׳", 30], ["אדר ב׳", 29]);
  else list.push(["אדר", 29]);
  list.push(["ניסן", 30], ["אייר", 29], ["סיוון", 30], ["תמוז", 29], ["אב", 30], ["אלול", 29]);
  return list;
}

function hebFromDayNum_(n) {
  var y = Math.floor((n - HEB_EPOCH_OFFSET) / 365.2468) + 1;
  while (hebNewYear_(y + 1) <= n) y++;
  while (hebNewYear_(y) > n) y--;
  var months = hebMonths_(y), rest = n - hebNewYear_(y), i = 0;
  while (rest >= months[i][1]) { rest -= months[i][1]; i++; }
  return { year: y, month: i, day: rest + 1 };
}

function hebToDayNum_(h) {
  var months = hebMonths_(h.year), n = hebNewYear_(h.year);
  for (var i = 0; i < h.month; i++) n += months[i][1];
  return n + h.day - 1;
}

// Exactly two Hebrew months earlier: same day, or the last day of a shorter month.
function twoHebrewMonthsBefore_(n) {
  var h = hebFromDayNum_(n), y = h.year, m = h.month - 2;
  if (m < 0) { y--; m += hebMonths_(y).length; }
  var day = Math.min(h.day, hebMonths_(y)[m][1]);
  return hebToDayNum_({ year: y, month: m, day: day });
}

function gematria_(num) {
  var ones = ["", "א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט"];
  var tens = ["", "י", "כ", "ל", "מ", "נ", "ס", "ע", "פ", "צ"];
  var hundreds = ["", "ק", "ר", "ש", "ת", "תק", "תר", "תש", "תת", "תתק"];
  var s = hundreds[Math.floor(num / 100)];
  var r = num % 100;
  if (r === 15) s += "טו";
  else if (r === 16) s += "טז";
  else s += tens[Math.floor(r / 10)] + ones[r % 10];
  return s.length === 1 ? s + "׳" : s.slice(0, -1) + "״" + s.slice(-1);
}

function hebString_(n) {
  var h = hebFromDayNum_(n);
  return gematria_(h.day) + " ב" + hebMonths_(h.year)[h.month][0] + " " + gematria_(h.year % 1000);
}

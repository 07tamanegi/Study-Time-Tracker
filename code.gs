const CONFIG = {
  RECORD: '記録',
  SETTINGS: '設定',
  DASHBOARD: 'ダッシュボード',
  SUMMARY: '集計',
  HEADERS: [
    'ID', '日付', '科目', '勉強内容', '教材名',
    '開始時刻', '終了時刻', '勉強時間（分）',
    '状態', '作成日時', '更新日時'
  ]
};

// 初期セットアップ
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const tz = 'Asia/Tokyo';
  ss.setSpreadsheetTimeZone(tz);

  const record = getOrCreateSheet_(ss, CONFIG.RECORD);
  record.clear();
  record.appendRow(CONFIG.HEADERS);
  record.setFrozenRows(1);

  const settings = getOrCreateSheet_(ss, CONFIG.SETTINGS);
  settings.clear();
  settings.getRange('A1:B5').setValues([
    ['設定項目', '値'],
    ['1日の目標時間（分）', 180],
    ['1か月の目標時間（分）', 9000],
    ['科目', '英語'],
    ['科目', '数学']
  ]);
  settings.getRange('A6:B9').setValues([
    ['科目', '国語'],
    ['科目', '理科'],
    ['科目', '社会'],
    ['科目', 'その他']
  ]);

  const dashboard = getOrCreateSheet_(ss, CONFIG.DASHBOARD);
  dashboard.clear();

  dashboard.getRange('A1:B5').setValues([
    ['Study Tracker', ''],
    ['今日の勉強時間（分）', ''],
    ['今月の勉強時間（分）', ''],
    ['月間目標達成率', ''],
    ['連続勉強日数', '']
  ]);

  dashboard.getRange('B2').setFormula(
    '=SUMIFS(記録!H:H,記録!B:B,TODAY(),記録!I:I,"完了")'
  );
  dashboard.getRange('B3').setFormula(
    '=SUMIFS(記録!H:H,記録!B:B,">="&EOMONTH(TODAY(),-1)+1,記録!B:B,"<"&EOMONTH(TODAY(),0)+1,記録!I:I,"完了")'
  );
  dashboard.getRange('B4').setFormula(
    '=IFERROR(B3/設定!B3,0)'
  );

  const summary = getOrCreateSheet_(ss, CONFIG.SUMMARY);
  summary.clear();
  summary.getRange('A1:B1').setValues([['日付', '勉強時間（分）']]);
  summary.getRange('A2').setFormula('=TODAY()-29');
  summary.getRange('A2:A31').setFormula(
    '=TODAY()-31+ROW()'
  );
  summary.getRange('B2').setFormula(
    '=SUMIFS(記録!H:H,記録!B:B,A2,記録!I:I,"完了")'
  );
  for (let i = 2; i <= 31; i++) {
    summary.getRange(i, 2).setFormula(
      `=SUMIFS(記録!H:H,記録!B:B,A${i},記録!I:I,"完了")`
    );
  }

  summary.getRange('D1:E1').setValues([['科目', '勉強時間（分）']]);
  summary.getRange('D2').setFormula(
    '=IFERROR(FILTER(設定!B4:B,設定!A4:A="科目"),"")'
  );
  summary.getRange('E2').setFormula(
    '=IF(D2="","",SUMIFS(記録!H:H,記録!C:C,D2,記録!I:I,"完了"))'
  );
  for (let i = 2; i <= 20; i++) {
    summary.getRange(i, 5).setFormula(
      `=IF(D${i}="","",SUMIFS(記録!H:H,記録!C:C,D${i},記録!I:I,"完了"))`
    );
  }

  // グラフ作成
  dashboard.insertChart(
    dashboard.newChart()
      .setChartType(Charts.ChartType.LINE)
      .addRange(summary.getRange('A1:B31'))
      .setPosition(7, 1, 0, 0)
      .setOption('title', '日別勉強時間')
      .setOption('legend', { position: 'none' })
      .build()
  );

  dashboard.insertChart(
    dashboard.newChart()
      .setChartType(Charts.ChartType.PIE)
      .addRange(summary.getRange('D1:E20'))
      .setPosition(7, 8, 0, 0)
      .setOption('title', '科目別勉強時間')
      .build()
  );

  record.getRange('F:G').setNumberFormat('yyyy/mm/dd hh:mm:ss');
  record.getRange('B:B').setNumberFormat('yyyy/mm/dd');
  record.getRange('H:H').setNumberFormat('0');
  dashboard.getRange('B4').setNumberFormat('0.0%');

  // API認証用トークンを初回生成
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('API_TOKEN')) {
    props.setProperty(
      'API_TOKEN',
      Utilities.getUuid() + Utilities.getUuid()
    );
  }

  SpreadsheetApp.flush();
}

// シート取得・作成
function getOrCreateSheet_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

// APIの入口
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents || '{}');
    const token = PropertiesService
      .getScriptProperties()
      .getProperty('API_TOKEN');

    if (!token || data.token !== token) {
      throw new Error('認証エラー');
    }

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);

    try {
      const result = handleAction_(data);
      return json_(result);
    } finally {
      lock.releaseLock();
    }

  } catch (err) {
    return json_({
      success: false,
      error: err.message
    });
  }
}

// 各操作の振り分け
function handleAction_(data) {
  switch (data.action) {
    case 'start':
      return startStudy_(data);

    case 'stop':
      return stopStudy_();

    case 'today':
      return getToday_();

    case 'monthly':
      return getMonthly_(data.month);

    case 'subjects':
      return getSubjects_();

    case 'update':
      return updateRecord_(data);

    case 'delete':
      return deleteRecord_(data);

    case 'active':
      return getActive_();

    default:
      throw new Error('不明な操作です');
  }
}

// 勉強開始
function startStudy_(data) {
  if (!data.subject) {
    throw new Error('科目を指定してください');
  }

  if (getActiveRow_() > 0) {
    throw new Error('すでに勉強中です。先に終了してください');
  }

  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const now = new Date();
  const id = Utilities.getUuid();

  sheet.appendRow([
    id,
    new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    data.subject,
    data.content || '',
    data.material || '',
    now,
    '',
    '',
    '勉強中',
    now,
    now
  ]);

  return {
    success: true,
    message: '勉強を開始しました',
    id: id,
    startTime: now
  };
}

// 勉強終了
function stopStudy_() {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const row = getActiveRow_();
  if (row === 0) {
    throw new Error('勉強中の記録がありません');
  }

  const now = new Date();
  const start = sheet.getRange(row, 6).getValue();
  const minutes = Math.max(
    0,
    Math.round((now.getTime() - start.getTime()) / 60000)
  );

  sheet.getRange(row, 7).setValue(now);
  sheet.getRange(row, 8).setValue(minutes);
  sheet.getRange(row, 9).setValue('完了');
  sheet.getRange(row, 11).setValue(now);

  return {
    success: true,
    message: '勉強を終了しました',
    id: sheet.getRange(row, 1).getValue(),
    minutes: minutes,
    startTime: start,
    endTime: now
  };
}

// 勉強中の行を取得
function getActiveRow_() {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const values = sheet.getDataRange().getValues();

  for (let i = values.length - 1; i >= 1; i--) {
    if (values[i][8] === '勉強中') return i + 1;
  }
  return 0;
}

// 現在の勉強時間を取得
function getActive_() {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const row = getActiveRow_();
  if (!row) {
    return { success: true, active: false };
  }

  const start = sheet.getRange(row, 6).getValue();
  const elapsed = Math.floor(
    (Date.now() - start.getTime()) / 60000
  );

  return {
    success: true,
    active: true,
    subject: sheet.getRange(row, 3).getValue(),
    content: sheet.getRange(row, 4).getValue(),
    material: sheet.getRange(row, 5).getValue(),
    id: sheet.getRange(row, 1).getValue(),
    startTime: start,
    elapsedMinutes: elapsed
  };
}

// 今日の集計
function getToday_() {
  const records = getCompletedRecords_();
  const today = Utilities.formatDate(
    new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'
  );

  const minutes = records
    .filter(r => r.date === today)
    .reduce((sum, r) => sum + r.minutes, 0);
    
  SpreadsheetApp.getActive()
  .getSheetByName(CONFIG.DASHBOARD)
  .getRange('B5')
  .setValue(getStreak_(records));

  return {
    success: true,
    date: today,
    totalMinutes: minutes,
    totalHours: +(minutes / 60).toFixed(2),
    streakDays: getStreak_(records)
  };
}

// 月別集計
function getMonthly_(month) {
  const target = month || Utilities.formatDate(
    new Date(), 'Asia/Tokyo', 'yyyy-MM'
  );

  const records = getCompletedRecords_()
    .filter(r => r.date.startsWith(target));

  const total = records.reduce(
    (sum, r) => sum + r.minutes, 0
  );

  const bySubject = {};
  records.forEach(r => {
    bySubject[r.subject] =
      (bySubject[r.subject] || 0) + r.minutes;
  });

  const settings = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.SETTINGS);
  const goal = Number(settings.getRange('B3').getValue()) || 0;

  return {
    success: true,
    month: target,
    totalMinutes: total,
    totalHours: +(total / 60).toFixed(2),
    goalMinutes: goal,
    achievementRate: goal ? +(total / goal * 100).toFixed(1) : 0,
    bySubject: bySubject,
    daily: getDailySummary_(records)
  };
}

// 日別集計
function getDailySummary_(records) {
  const result = {};
  records.forEach(r => {
    result[r.date] = (result[r.date] || 0) + r.minutes;
  });
  return result;
}

// 科目一覧
function getSubjects_() {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.SETTINGS);

  const values = sheet.getRange('A4:B100').getValues();
  const subjects = values
    .filter(r => r[0] === '科目' && r[1])
    .map(r => r[1]);

  return { success: true, subjects: subjects };
}

// 完了した記録を取得
function getCompletedRecords_() {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const values = sheet.getDataRange().getValues();

  return values.slice(1)
    .filter(r => r[8] === '完了')
    .map(r => ({
      id: r[0],
      date: Utilities.formatDate(
        new Date(r[1]), 'Asia/Tokyo', 'yyyy-MM-dd'
      ),
      subject: r[2],
      content: r[3],
      material: r[4],
      minutes: Number(r[7]) || 0
    }));
}

// 連続勉強日数
function getStreak_(records) {
  const days = [...new Set(records.map(r => r.date))]
    .sort()
    .reverse();

  if (!days.length) return 0;

  const today = Utilities.formatDate(
    new Date(), 'Asia/Tokyo', 'yyyy-MM-dd'
  );
  const yesterday = Utilities.formatDate(
    new Date(Date.now() - 86400000),
    'Asia/Tokyo', 'yyyy-MM-dd'
  );

  if (days[0] !== today && days[0] !== yesterday) return 0;

  let streak = 0;
  let expected = new Date(days[0] + 'T00:00:00+09:00');

  for (const day of days) {
    const current = Utilities.formatDate(
      expected, 'Asia/Tokyo', 'yyyy-MM-dd'
    );
    if (day !== current) break;
    streak++;
    expected.setDate(expected.getDate() - 1);
  }

  return streak;
}

// 履歴編集
function updateRecord_(data) {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const row = findRecordRow_(data.id);
  if (!row) throw new Error('記録が見つかりません');

  const fields = {
    subject: 3,
    content: 4,
    material: 5
  };

  Object.keys(fields).forEach(key => {
    if (data[key] !== undefined) {
      sheet.getRange(row, fields[key]).setValue(data[key]);
    }
  });

  sheet.getRange(row, 11).setValue(new Date());

  return { success: true, message: '記録を更新しました' };
}

// 履歴削除
function deleteRecord_(data) {
  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const row = findRecordRow_(data.id);
  if (!row) throw new Error('記録が見つかりません');

  sheet.deleteRow(row);

  return { success: true, message: '記録を削除しました' };
}

// ID検索
function findRecordRow_(id) {
  if (!id) return 0;

  const sheet = SpreadsheetApp.getActive()
    .getSheetByName(CONFIG.RECORD);

  const ids = sheet.getRange(
    2, 1, Math.max(sheet.getLastRow() - 1, 1), 1
  ).getValues();

  const index = ids.findIndex(r => r[0] === id);
  return index < 0 ? 0 : index + 2;
}

// JSON出力
function json_(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * FSA Camp Consent: mail endpoint.
 * The form (hosted on GitHub Pages) posts each signed submission here. This script builds a PDF and
 * emails it to FSA and to the parent. Setup: see ../SETUP.md. Edit the settings below, then deploy as a web app.
 */

// 1. FSA's dedicated inbox(es) for submissions. Several addresses: separate with commas.
var FSA_EMAIL = 'REPLACE-WITH-FSA-EMAIL@example.com';
// 2. Sender name, and the Drive folder that keeps a copy of every PDF (created for you).
var SENDER_NAME = 'Firaz Skating Academy';
var FOLDER_NAME = 'FSA Camp Consents';
// 3. Safety limits. The form address is public, so these stop it being misused to send spam.
var MAX_PER_EMAIL_PER_DAY = 4;      // submissions per parent email per day
var MAX_TOTAL_PER_DAY = 150;        // submissions in total per day
var ACTIVE_UNTIL = '2026-12-12';    // form stops accepting after this date (Maldives time). Empty string = no end date.

var PHOTOS = { all: 'Yes, group and individual photos', group: 'Group photos only', none: 'No photos' };
var CAMP = [['Camp', 'RARS Elite Performance Camp 2026'], ['Venue', 'VOC Skating Rink, VOC Park, Gopalapuram, Gandhipuram, Coimbatore, Tamil Nadu 641018, India'], ['Dates', '13 to 22 December 2026'], ['Organised by', 'Firaz Skating Academy (FSA)']];

function doGet() { return ContentService.createTextOutput('FSA camp consent mail endpoint is running.'); }

function doPost(e) {
  var out;
  try {
    var body = JSON.parse(e.postData.contents);
    out = submitConsent_(body);
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function submitConsent_(p) {
  if (ACTIVE_UNTIL && Utilities.formatDate(new Date(), 'Indian/Maldives', 'yyyy-MM-dd') > ACTIVE_UNTIL) throw new Error('This form is closed. Please contact FSA.');
  var r = clean_(p && p.rec);
  var sig = (p && typeof p.sig === 'string' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(p.sig) && p.sig.length < 300000) ? p.sig : '';

  var bad = [];
  ['yname', 'sname', 'rel', 'mobile', 'email', 'child', 'dob', 'trav', 'fit', 'health', 'emName', 'emPhone', 'ins', 'photos'].forEach(function (k) { if (!r[k]) bad.push(k); });
  if (!/^\S+@\S+\.\S+$/.test(r.email)) bad.push('email');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.dob)) bad.push('dob');
  if (r.trav === 'yes' && (!r.bkName || !r.bkMobile)) bad.push('backup');
  if (r.trav === 'no' && !r.travWho) bad.push('travWho');
  if ((r.health === 'yes' || r.fit === 'restrict') && !r.healthTxt) bad.push('healthTxt');
  if (r.ins === 'yes' && !r.insTxt) bad.push('insTxt');
  if (!PHOTOS[r.photos]) bad.push('photos');
  if (r.sname.split(/\s+/).length < 2) bad.push('sname');
  if (bad.length) throw new Error('Some answers were missing or invalid (' + bad.join(', ') + ').');

  // Limits (per parent email and overall).
  var cache = CacheService.getScriptCache(), day = Utilities.formatDate(new Date(), 'Indian/Maldives', 'yyyyMMdd');
  var kE = 'e:' + day + ':' + r.email.toLowerCase(), kT = 't:' + day;
  var nE = Number(cache.get(kE) || 0), nT = Number(cache.get(kT) || 0);
  if (nE >= MAX_PER_EMAIL_PER_DAY) throw new Error('This email address has already submitted several forms today.');
  if (nT >= MAX_TOTAL_PER_DAY) throw new Error('The form has reached its daily limit.');
  cache.put(kE, String(nE + 1), 21600); cache.put(kT, String(nT + 1), 21600);

  // Keep the reference the parent already sees on their own copy.
  r.ref = /^FSA-[0-9A-F]{8}$/.test(String(p.rec && p.rec.ref)) ? p.rec.ref : 'FSA-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
  var when = Utilities.formatDate(new Date(), 'Indian/Maldives', 'd MMM yyyy, HH:mm') + ' (Maldives time)';

  var pdf = Utilities.newBlob(pdfHtml_(r, sig, when), 'text/html', 'consent.html').getAs('application/pdf').setName('FSA-camp-consent-' + r.ref + '.pdf');

  try {
    var it = DriveApp.getFoldersByName(FOLDER_NAME);
    (it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME)).createFile(pdf);
  } catch (e) { console.error('Drive save failed: ' + e); }

  // FSA copy first: if this fails, the parent is told and can send the PDF by WhatsApp instead.
  MailApp.sendEmail({
    to: FSA_EMAIL, subject: 'Camp consent: ' + line_(r.child) + ' (' + r.ref + ')', name: SENDER_NAME, replyTo: r.email, attachments: [pdf],
    body: textSummary_(r, when) + '\n\nThe signed PDF is attached.'
  });
  var parentEmailed = false;
  try {
    MailApp.sendEmail({
      to: r.email, subject: 'Your camp consent for ' + line_(r.child) + ' (' + r.ref + ')', name: SENDER_NAME, replyTo: FSA_EMAIL.split(',')[0].trim(), attachments: [pdf],
      body: 'Dear ' + line_(r.sname) + ',\n\nThank you. FSA has received your consent form for ' + line_(r.child) + '. Your reference is ' + r.ref + '. A signed PDF copy is attached for your records.\n\n' +
        'If anything in it is wrong, or anything changes before the camp, please tell FSA straight away by replying to this email.\n\nFiraz Skating Academy'
    });
    parentEmailed = true;
  } catch (e) { console.error('Parent email failed: ' + e); }
  return { ok: true, ref: r.ref, parentEmailed: parentEmailed };
}

/* ---------- helpers ---------- */
function str_(v, max) { return (typeof v === 'string' ? v : '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 300); }
function line_(v) { return String(v).replace(/[\r\n]+/g, ' '); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function clean_(x) {
  x = x || {};
  var r = {};
  ['yname', 'sname', 'rel', 'mobile', 'email', 'child', 'dob', 'trav', 'travWho', 'bkName', 'bkMobile', 'other', 'fit', 'health', 'blood', 'hospital', 'emName', 'emPhone', 'ins', 'photos', 'version'].forEach(function (k) { r[k] = str_(x[k], 200); });
  r.healthTxt = str_(x.healthTxt, 2000); r.insTxt = str_(x.insTxt, 500);
  return r;
}
function textSummary_(r, when) {
  return ['FSA OVERSEAS TRAINING CAMP, 13 TO 22 DECEMBER 2026', 'Parent / guardian consent. Reference ' + r.ref, 'Submitted ' + when + ' · rules version ' + r.version, '',
    'SIGNED BY: ' + r.sname + ' (' + r.rel + ')', 'Mobile: ' + r.mobile + '   Email: ' + r.email, '',
    'CHILD: ' + r.child + ' (born ' + r.dob + ')',
    r.trav === 'yes' ? 'Travelling with child: YES. Back-up adult: ' + r.bkName + ', ' + r.bkMobile : 'Travelling with child: NO. Travelling adult: ' + r.travWho + ' (this parent consents to the child\'s participation)',
    'Other parent/guardian: ' + (r.other || 'not given'), '',
    'FIT FOR ALL TRAINING: ' + (r.fit === 'yes' ? 'Yes, fully fit' : 'With restrictions or recovering'),
    'HEALTH: ' + ((r.health === 'yes' || r.fit === 'restrict') ? r.healthTxt : 'Nothing to report'), 'Blood group: ' + (r.blood || 'not given') + '   Preferred hospital: ' + (r.hospital || 'not given'),
    'EMERGENCY CONTACT (Maldives): ' + r.emName + ', ' + r.emPhone, 'INSURANCE beyond Aasandha: ' + (r.ins === 'yes' ? r.insTxt : 'None'), 'PHOTOS: ' + PHOTOS[r.photos]].join('\n');
}
function pdfHtml_(r, sig, when) {
  var helm = 'My child will wear a helmet at every session. Wrist guards, knee pads and elbow pads are required for beginner and intermediate skaters. If my child is an advanced or elite skater and skates without them with the coach\'s agreement, I accept that choice and the added risk of injury.';
  var agreed = [
    'I give permission for my child to attend and take part in the camp activities organised by Firaz Skating Academy, subject to the camp rules, safety instructions and supervision arrangements. I have disclosed all known medical conditions, allergies, injuries, medication and restrictions that may affect my child\'s ability to take part safely, and I will tell FSA promptly of any change.',
    'I have read the camp rules, and agree to follow the Code of Conduct for parents and guardians. I accept the shared responsibility rules (coaches are in charge of my child from sign-in to sign-out; at all other times I or my back-up adult am responsible), the reporting rules and the consequences of breaches. I have read the Children\'s Code with my child, and my back-up adult has the rules. My child understands that they must follow the instructions of coaches and camp staff, respect other participants and follow the camp safety and conduct rules. I will make sure my child behaves respectfully and with discipline, and I take responsibility for the conduct of those in my care (my child and my back-up adult).',
    'I accept the risks of skating and overseas travel. FSA will take reasonable precautions and provide appropriate supervision but cannot guarantee that injuries will not occur. I have read the release and indemnity: FSA will help with the cost of treatment for injuries to my child during scheduled training, as a matter of policy and without admitting legal liability; apart from that help, FSA and its officials, coaches and volunteers are not liable for injury, loss or damage arising from the ordinary risks of skating and travel, to the extent Maldivian law allows. This does not apply to negligence, gross negligence, wilful misconduct or abuse, or to liability the law does not allow to be excluded. I remain responsible for loss or damage caused by my child as the law provides (including section 44 of the Protection of the Rights of Children Act). Nothing prevents me from reporting a concern to the authorities. ' + helm,
    'I authorise a doctor or hospital to give emergency treatment necessary to protect my child\'s life or health if neither I, my child\'s other travelling parent nor the back-up adult can be reached in time, and the Camp Lead to take my child to the nearest suitable hospital, accompanied by a parent or named adult where possible. Coaches give no medicine unless I authorise it in writing.',
    'I agree that FSA may use and share my child\'s and my details, including health information, only as needed to run the camp (partner organisation, airlines and travel agents, accommodation and venue, insurers, doctors and hospitals, and authorities where the law requires), and that FSA will keep it secure and delete or return it after the camp unless the law requires otherwise.',
    'I declare that the information in this form is true and complete, that I have authority to give these consents for my child, and that I have read and understood every part of this form. I will tell FSA at once if anything changes.'];
  var rows = CAMP.concat([['Reference', r.ref], ['Signed', when], ['Signed by', r.sname + ' (' + r.rel + ')'], ['Contact', r.mobile + ' · ' + r.email], ['Child', r.child + ', born ' + r.dob],
    ['Travelling with child', r.trav === 'yes' ? 'Yes' : 'No. Travelling adult: ' + r.travWho],
    [r.trav === 'yes' ? 'Back-up adult' : 'Parent consent', r.trav === 'yes' ? r.bkName + ', ' + r.bkMobile : 'This parent consents to the child taking part in the care of the adult named above'],
    ['Other parent / guardian', r.other || 'Not given'], ['Fit for all training', r.fit === 'yes' ? 'Yes, fully fit' : 'With restrictions or recovering (see below)'],
    ['Health', (r.health === 'yes' || r.fit === 'restrict') ? r.healthTxt : 'Nothing to report'], ['Blood group', r.blood || 'Not given'], ['Preferred hospital / clinic', r.hospital || 'Not given'],
    ['Emergency contact (Maldives)', r.emName + ', ' + r.emPhone], ['Insurance beyond Aasandha', r.ins === 'yes' ? r.insTxt : 'None'], ['Photos on FSA channels', PHOTOS[r.photos]]]);
  return '<html><body style="font-family:Arial,Helvetica,sans-serif;font-size:11px;color:#111;margin:24px">' +
    '<h2 style="margin:0 0 2px">Firaz Skating Academy</h2><h3 style="margin:0 0 10px;font-weight:normal">Camp participant information and parent / guardian consent</h3>' +
    '<table style="width:100%;border-collapse:collapse">' + rows.map(function (x) { return '<tr><td style="width:32%;padding:4px 6px;border-bottom:1px solid #ccc;color:#555;vertical-align:top">' + esc_(x[0]) + '</td><td style="padding:4px 6px;border-bottom:1px solid #ccc">' + esc_(x[1]) + '</td></tr>'; }).join('') + '</table>' +
    '<h4 style="margin:14px 0 4px">Confirmed and agreed</h4><ol style="padding-left:18px;margin:0">' + agreed.map(function (a) { return '<li style="margin-bottom:5px">' + esc_(a) + '</li>'; }).join('') + '</ol>' +
    '<h4 style="margin:14px 0 4px">Signature</h4><p style="font-size:16px;margin:0 0 4px"><i>' + esc_(r.sname) + '</i> (typed)</p>' +
    (sig ? '<img src="' + sig + '" style="max-width:240px;border-bottom:1px solid #777">' : '') +
    '<table style="width:100%;border:1px solid #444;margin-top:14px;border-collapse:collapse"><tr><td style="padding:8px"><b>FOR FSA USE ONLY</b><br><br>Form received by: ____________________ &nbsp; Date received: ____________<br><br>Health information reviewed by: ____________________<br><br>Follow-up required: &nbsp; [ ] No &nbsp; [ ] Yes, details: ______________________<br><br>Emergency contact verified: &nbsp; [ ] Yes &nbsp; [ ] No<br><br>Notes: ______________________________________________</td></tr></table>' +
    '<p style="color:#555;margin-top:10px">Signed electronically on ' + esc_(when) + '. Reference ' + esc_(r.ref) + '. Camp rules version ' + esc_(r.version) + '. CONFIDENTIAL: participant and health information.</p></body></html>';
}

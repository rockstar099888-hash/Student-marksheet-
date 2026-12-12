/* PREVIEW back end: same functions as api-http.js, but everything runs inside the browser
   (data kept in localStorage). The real project uses the Java server instead. */
var API = (function () {
  var KEY = 'jit-portal-students-v1';
  var SUBJECTS = ['Maths', 'Physics', 'Java'];
  var GRADES = [['S', 'Outstanding', 90], ['A', 'Excellent', 80], ['B', 'Very Good', 70], ['C', 'Good', 60], ['D', 'Average', 50], ['E', 'Pass', 40], ['F', 'Fail', 0]];
  var EXAMPLES = [
    { name: 'Asha Rao', usn: '1JT24CS001', marks: [90, 85, 95] },
    { name: 'Ravi Kumar', usn: '1JT24CS002', marks: [45, 62, 58] },
    { name: 'Meena Iyer', usn: '1JT24CS003', marks: [72, 68, 80] }
  ];
  var loggedIn = false, captchas = {}, memory = null;

  function read() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(s)) return s; } catch (e) {}
    return memory || (memory = JSON.parse(JSON.stringify(EXAMPLES)));
  }
  function write(list) { memory = list; try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} }

  function full(s) {
    var total = s.marks.reduce(function (a, b) { return a + b; }, 0);
    var pct = total * 100 / (SUBJECTS.length * 100), g = GRADES[6];
    for (var i = 0; i < GRADES.length; i++) { if (pct >= GRADES[i][2]) { g = GRADES[i]; break; } }
    return { name: s.name, usn: s.usn, marks: s.marks.slice(), total: total,
             percentage: Math.round(pct * 100) / 100, grade: g[0], remark: g[1] };
  }
  function fail(msg) { return Promise.reject(new Error(msg)); }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function norm(t) { return String(t || '').trim().replace(/\s+/g, ' ').toLowerCase(); }

  return {
    mode: 'preview',
    captcha: function () {
      var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', text = '', i;
      for (i = 0; i < 5; i++) text += chars.charAt(rnd(chars.length));
      var id = String(Date.now()) + rnd(1e6);
      captchas = {}; captchas[id] = text;
      var cols = ['#0b1f4b', '#1b3a8a', '#8a5a00', '#14532d', '#7f1d1d'];
      var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 54' width='160' height='54'><rect width='160' height='54' rx='6' fill='#f4f6fb'/>";
      for (i = 0; i < 6; i++) svg += "<line x1='" + rnd(160) + "' y1='" + rnd(54) + "' x2='" + rnd(160) + "' y2='" + rnd(54) + "' stroke='" + cols[rnd(5)] + "' stroke-opacity='.35' stroke-width='1.3'/>";
      for (i = 0; i < 5; i++) {
        var x = 14 + i * 28, y = 36 + rnd(9) - 4, rot = rnd(41) - 20;
        svg += "<text x='" + x + "' y='" + y + "' font-size='" + (28 + rnd(6)) + "' font-weight='700' font-family='Verdana,monospace' fill='" + cols[rnd(5)] + "' transform='rotate(" + rot + " " + x + " " + y + ")'>" + text.charAt(i) + '</text>';
      }
      return Promise.resolve({ id: id, svg: svg + '</svg>' });
    },
    facultyLogin: function (id, pw) {
      if (String(id).trim().toLowerCase() === 'faculty' && pw === 'jit@123') { loggedIn = true; return Promise.resolve(); }
      return fail('Wrong faculty ID or password');
    },
    facultyLogout: function () { loggedIn = false; },
    list: function () { return loggedIn ? Promise.resolve(read().map(full)) : fail('Faculty login required'); },
    add: function (name, usn, marks) {
      if (!loggedIn) return fail('Faculty login required');
      name = name.replace(/,/g, ' ').trim(); usn = usn.replace(/,/g, '').trim();
      if (!name || !usn) return fail('Enter both name and USN');
      var list = read();
      if (list.some(function (s) { return norm(s.usn) === norm(usn); })) return fail('USN ' + usn + ' already exists');
      var nums = [];
      for (var i = 0; i < SUBJECTS.length; i++) {
        var t = String(marks[i]).trim();
        if (!/^-?\d+$/.test(t)) return fail(SUBJECTS[i] + ": '" + t + "' is not a number");
        var n = parseInt(t, 10);
        if (n < 0 || n > 100) return fail(SUBJECTS[i] + ': marks must be 0-100, got ' + n);
        nums.push(n);
      }
      list.push({ name: name, usn: usn, marks: nums }); write(list);
      return Promise.resolve({ student: full(list[list.length - 1]) });
    },
    remove: function (usn) {
      if (!loggedIn) return fail('Faculty login required');
      write(read().filter(function (s) { return norm(s.usn) !== norm(usn); }));
      return Promise.resolve({ ok: true });
    },
    studentLogin: function (f) {
      var expected = captchas[f.captchaId]; captchas = {};
      if (!expected || expected.toLowerCase() !== String(f.captcha || '').trim().toLowerCase()) return fail('Captcha is incorrect. Try the new one.');
      var hit = read().filter(function (s) { return norm(s.usn) === norm(f.usn) && norm(s.name) === norm(f.name); })[0];
      return hit ? Promise.resolve(full(hit)) : fail('USN and name do not match any student record');
    }
  };
})();

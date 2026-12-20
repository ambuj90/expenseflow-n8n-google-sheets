// The expense policy. The same file is used in three places:
// the demo page, the Node server tests, and the "Check claim" node in n8n
// (scripts/build-workflow.js copies it there). Change it here, then run: npm run build
(function (root) {
  const LIMITS = {
    Travel: 3000,
    Meals: 1500,
    Hotel: 5000,
    'Office supplies': 2000,
    Software: 2500,
  };
  const DEPARTMENTS = ['Sales', 'Engineering', 'HR', 'Finance', 'Operations'];
  const MAX_AGE_DAYS = 60;
  const MAX_TOTAL = 500000;

  const COLUMNS = [
    'Claim ID', 'Employee', 'Category', 'Vendor', 'Bill total', 'Status', 'Reason', 'Department',
    'Bill number', 'Bill date', 'GST in bill', 'Submitted', 'Bill key',
  ];

  const text = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  const money = (v) => (v === '' || v == null ? NaN : Math.round(Number(v) * 100) / 100);
  const rupees = (n) => '₹' + n.toLocaleString('en-IN');

  // Today's date in India, whatever time zone the server runs in
  function todayIST(now) {
    return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
  }

  function isDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s;
  }

  // The same bill typed as "INV 104" or "inv-104" gives the same key
  function billKey(vendor, billNumber) {
    const clean = (s) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
    return clean(vendor) + '#' + clean(billNumber);
  }

  function checkClaim(input, now = new Date(), random = Math.random) {
    const b = input && typeof input === 'object' ? input : {};
    const errors = {};
    const employee = text(b.employee, 60);
    const department = text(b.department, 40);
    const category = text(b.category, 40);
    const vendor = text(b.vendor, 80);
    const billNumber = text(b.billNumber, 40);
    const billDate = text(b.billDate, 10);
    const total = money(b.total);
    const gst = b.gst === '' || b.gst == null ? 0 : money(b.gst);
    const today = todayIST(now);

    if (employee.length < 2) errors.employee = 'Enter your name';
    if (!DEPARTMENTS.includes(department)) errors.department = 'Choose a department';
    if (!Object.hasOwn(LIMITS, category)) errors.category = 'Choose a category';
    if (!/[\p{L}\p{N}]/u.test(vendor)) errors.vendor = 'Enter the shop or company on the bill';
    if (!/[\p{L}\p{N}]/u.test(billNumber)) errors.billNumber = 'Enter the bill number';
    if (!isDate(billDate)) errors.billDate = 'Enter the date on the bill';
    else if (billDate > today) errors.billDate = 'The bill date is in the future';
    if (!(total > 0)) errors.total = 'Enter the bill total';
    else if (total > MAX_TOTAL) errors.total = 'Claims above ' + rupees(MAX_TOTAL) + ' go to Finance directly';
    if (!(gst >= 0)) errors.gst = 'GST must be a number';
    else if (total > 0 && gst >= total) errors.gst = 'GST must be less than the bill total';

    if (Object.keys(errors).length) return { ok: false, errors };

    const reasons = [];
    if (total > LIMITS[category]) reasons.push('Over the ' + rupees(LIMITS[category]) + ' limit for ' + category.toLowerCase());
    const age = Math.round((Date.parse(today) - Date.parse(billDate)) / 86400000);
    if (age > MAX_AGE_DAYS) reasons.push('Bill is ' + age + ' days old');

    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let tail = '';
    for (let i = 0; i < 5; i++) tail += abc[Math.floor(random() * abc.length)];
    const ist = new Date(now.getTime() + 330 * 60000).toISOString();

    return {
      ok: true,
      needsApproval: reasons.length > 0,
      row: {
        'Claim ID': 'EXP-' + today.replace(/-/g, '') + '-' + tail,
        Submitted: ist.slice(0, 10) + ' ' + ist.slice(11, 16),
        Employee: employee,
        Department: department,
        Category: category,
        Vendor: vendor,
        'Bill number': billNumber,
        'Bill date': billDate,
        'Bill total': total,
        'GST in bill': gst,
        Status: reasons.length ? 'Needs approval' : 'Approved',
        Reason: reasons.join('. ') || 'Within policy',
        'Bill key': billKey(vendor, billNumber),
      },
    };
  }

  const api = { LIMITS, DEPARTMENTS, COLUMNS, MAX_AGE_DAYS, checkClaim, billKey, todayIST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ExpenseRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

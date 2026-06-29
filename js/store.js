const Store = {
  pvz: [],
  employees: [],
  shifts: [],
  payments: [],

  async loadAll() {
    const [pvz, employees, shifts, payments] = await Promise.all([
      API.getAll('pvz'),
      API.getAll('employee'),
      API.getAll('shift'),
      API.getAll('payment'),
    ]);

    this.pvz = pvz;
    this.employees = employees;
    this.shifts = shifts;
    this.payments = payments;
  },

  pvzName(id) {
    const pvz = this.pvz.find((item) => String(item.id) === String(id));
    return pvz ? pvz.name : '—';
  },

  pvzRate(id) {
    const pvz = this.pvz.find((item) => String(item.id) === String(id));
    return pvz ? Number(pvz.rate) || 0 : 0;
  },

  employeeName(id) {
    const employee = this.employees.find((item) => String(item.id) === String(id));
    return employee ? employee.name : '—';
  },

  employee(id) {
    return this.employees.find((item) => String(item.id) === String(id)) || null;
  },

  employeeBelongsToPvz(employeeOrId, pvzId) {
    const employee = typeof employeeOrId === 'object' ? employeeOrId : this.employee(employeeOrId);
    if (!employee || !pvzId) return false;

    if (employee.pvzId !== undefined && employee.pvzId !== null && employee.pvzId !== '') {
      return String(employee.pvzId) === String(pvzId);
    }

    return this.shifts.some((shift) => (
      String(shift.employeeId) === String(employee.id) && String(shift.pvzId) === String(pvzId)
    ));
  },

  employeesForPvz(pvzId) {
    return this.employees.filter((employee) => this.employeeBelongsToPvz(employee, pvzId));
  },

  paymentForDay(pvzId, date) {
    return this.payments.find((payment) => (
      String(payment.pvzId) === String(pvzId) && payment.date === date
    )) || null;
  },
};

function makeToken() {
  return Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8);
}

window.Store = Store;
window.makeToken = makeToken;

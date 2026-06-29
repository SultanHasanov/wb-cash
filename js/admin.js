const ADMIN_PASSWORD = 'admin';
const WORK_START_HOUR = 8;
const WORK_END_HOUR = 21;
const WORK_START = WORK_START_HOUR * 60;
const WORK_END = WORK_END_HOUR * 60;
const WORK_HOURS = WORK_END_HOUR - WORK_START_HOUR;
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

let activeTab = 'pvz';
let selectedPvzId = null;
let selectedDate = dateToIso(new Date());
let visibleMonth = selectedDate.slice(0, 7);
let activeModalDate = null;

const $ = (sel, root = document) => root.querySelector(sel);

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'style') node.setAttribute('style', value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (value !== null && value !== undefined) node.setAttribute(key, value);
  });

  (Array.isArray(children) ? children : [children]).forEach((child) => {
    if (child === null || child === undefined) return;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  });

  return node;
}

function sameId(a, b) {
  return String(a) === String(b);
}

function initAuth() {
  $('#loginForm').addEventListener('submit', (event) => {
    event.preventDefault();
    tryLogin();
  });

  if (sessionStorage.getItem('admin_ok') === '1') {
    showApp();
  }
}

function tryLogin() {
  if ($('#pwd').value === ADMIN_PASSWORD) {
    sessionStorage.setItem('admin_ok', '1');
    showApp();
    return;
  }

  $('#loginMsg').innerHTML = '';
  $('#loginMsg').appendChild(el('div', { class: 'msg err', text: 'Неверный пароль' }));
}

async function showApp() {
  $('#login').style.display = 'none';
  $('#app').style.display = 'block';
  $('#logoutBtn').addEventListener('click', () => {
    sessionStorage.removeItem('admin_ok');
    location.reload();
  });

  document.querySelectorAll('.step').forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeDayModal();
  });

  try {
    await Store.loadAll();
    selectedPvzId = Store.pvz[0] ? Store.pvz[0].id : null;
    renderAll();
  } catch (error) {
    flash(error.message, 'err');
  }
}

function switchTab(name) {
  activeTab = name;
  document.querySelectorAll('.step').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.tab === name);
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${name}`);
  });
}

function renderAll() {
  syncSelectedState();
  updateSummary();
  renderPvz();
  renderEmployees();
  renderSchedule();
  switchTab(activeTab);
}

function syncSelectedState() {
  if (!Store.pvz.length) {
    selectedPvzId = null;
    return;
  }

  if (!selectedPvzId || !Store.pvz.some((pvz) => sameId(pvz.id, selectedPvzId))) {
    selectedPvzId = Store.pvz[0].id;
  }

  if (!selectedDate.startsWith(visibleMonth)) {
    selectedDate = `${visibleMonth}-01`;
  }
}

function updateSummary() {
  const selectedPvz = Store.pvz.find((pvz) => sameId(pvz.id, selectedPvzId));
  const rate = selectedPvz ? ` · ставка ${money(Store.pvzRate(selectedPvz.id))}/ч` : '';
  const employeesCount = selectedPvz ? Store.employeesForPvz(selectedPvz.id).length : Store.employees.length;
  $('#appSummary').textContent = `${Store.pvz.length} ПВЗ · ${employeesCount} сотрудников в ПВЗ · ${Store.shifts.length} смен${rate}`;
}

function flash(message, kind = 'ok') {
  const box = $('#globalMsg');
  box.innerHTML = '';
  box.appendChild(el('div', { class: `msg ${kind}`, text: message }));
  setTimeout(() => {
    box.innerHTML = '';
  }, 3200);
}

function modalFlash(message, kind = 'err') {
  const box = $('#modalMsg');
  if (!box) {
    flash(message, kind);
    return;
  }

  box.innerHTML = '';
  box.appendChild(el('div', { class: `msg ${kind}`, text: message }));
}

function renderPvz() {
  const panel = $('#panel-pvz');
  panel.innerHTML = '';

  panel.appendChild(el('div', { class: 'panel-surface' }, [
    sectionHead('ПВЗ и ставки', `${Store.pvz.length} всего`),
    el('form', { class: 'form-grid pvz-form', onsubmit: addPvz }, [
      field('Название ПВЗ', el('input', { id: 'pvzName', autocomplete: 'off', placeholder: 'Например, ПВЗ-1' })),
      field('Ставка, ₽/час', el('input', { id: 'pvzRate', type: 'number', min: '0', step: '1', inputmode: 'numeric', placeholder: '250' })),
      el('button', { class: 'btn primary', type: 'submit' }, '+ Добавить'),
    ]),
  ]));

  const list = el('div', { class: 'entity-list' });
  if (!Store.pvz.length) {
    list.appendChild(el('div', { class: 'empty', text: 'ПВЗ пока нет' }));
  } else {
    Store.pvz.forEach((pvz) => {
      const payroll = monthPayroll(pvz.id, visibleMonth);
      list.appendChild(el('div', { class: 'entity-card' }, [
        el('div', {}, [
          el('div', { class: 'entity-title', text: pvz.name }),
          el('div', { class: 'entity-sub', text: `Ставка: ${money(Store.pvzRate(pvz.id))}/ч · к выплате: ${money(payroll.unpaid)}` }),
        ]),
        el('div', { class: 'entity-actions' }, [
          el('button', { class: 'btn small ghost', type: 'button', onclick: () => selectPvzForSchedule(pvz.id) }, 'График'),
          el('button', { class: 'btn small ghost', type: 'button', onclick: () => editPvz(pvz) }, 'Изменить'),
          el('button', { class: 'btn small danger', type: 'button', onclick: () => deletePvz(pvz) }, 'Удалить'),
        ]),
      ]));
    });
  }

  panel.appendChild(el('div', { class: 'panel-surface' }, [
    sectionHead('Список ПВЗ', ''),
    list,
  ]));
}

async function addPvz(event) {
  event.preventDefault();
  const nameInput = $('#pvzName');
  const rateInput = $('#pvzRate');
  const name = nameInput.value.trim();
  const rate = Number(rateInput.value);
  if (!name) return flash('Введите название ПВЗ', 'err');
  if (!(rate >= 0)) return flash('Введите ставку ПВЗ', 'err');

  try {
    const created = await API.create({ type: 'pvz', name, rate });
    Store.pvz.push(created);
    selectedPvzId = created.id;
    nameInput.value = '';
    rateInput.value = '';
    renderAll();
    flash('ПВЗ добавлен');
  } catch (error) {
    flash(error.message, 'err');
  }
}

function selectPvzForSchedule(id) {
  selectedPvzId = id;
  activeTab = 'schedule';
  renderAll();
}

async function editPvz(pvz) {
  const name = prompt('Название ПВЗ', pvz.name);
  if (name === null) return;
  const nextName = name.trim();
  if (!nextName) return flash('Введите название ПВЗ', 'err');

  const rateValue = prompt('Ставка, ₽/час', String(Store.pvzRate(pvz.id)));
  if (rateValue === null) return;
  const rate = Number(rateValue);
  if (!(rate >= 0)) return flash('Введите ставку ПВЗ', 'err');

  try {
    await API.patch(pvz.id, { name: nextName, rate });
    pvz.name = nextName;
    pvz.rate = rate;
    renderAll();
    flash('ПВЗ обновлен');
  } catch (error) {
    flash(error.message, 'err');
  }
}

async function deletePvz(pvz) {
  if (!confirm(`Удалить ПВЗ «${pvz.name}»?`)) return;

  try {
    await API.remove(pvz.id);
    Store.pvz = Store.pvz.filter((item) => !sameId(item.id, pvz.id));
    if (sameId(selectedPvzId, pvz.id)) selectedPvzId = Store.pvz[0] ? Store.pvz[0].id : null;
    renderAll();
  } catch (error) {
    flash(error.message, 'err');
  }
}

function renderEmployees() {
  const panel = $('#panel-employees');
  panel.innerHTML = '';

  if (!Store.pvz.length) {
    panel.appendChild(el('div', { class: 'panel-surface' }, [
      sectionHead('Сотрудники', ''),
      el('div', { class: 'empty', text: 'Сначала добавьте ПВЗ' }),
    ]));
    return;
  }

  const selectedPvz = Store.pvz.find((pvz) => sameId(pvz.id, selectedPvzId)) || Store.pvz[0];
  const employees = Store.employeesForPvz(selectedPvz.id);

  panel.appendChild(el('div', { class: 'panel-surface' }, [
    sectionHead('Сотрудники', `${selectedPvz.name} · ${employees.length} сотрудников`),
    el('form', { class: 'form-grid employee-form', onsubmit: addEmployee }, [
      field('ПВЗ', el('select', {
        id: 'employeePvz',
        onchange: (event) => {
          selectedPvzId = event.target.value;
          renderAll();
        },
      }, Store.pvz.map((pvz) => el('option', {
        value: pvz.id,
        selected: sameId(pvz.id, selectedPvz.id) ? '' : null,
      }, pvz.name)))),
      field('Имя сотрудника', el('input', { id: 'employeeName', autocomplete: 'off', placeholder: 'Например, Наргиза' })),
      el('button', { class: 'btn primary', type: 'submit' }, '+ Добавить'),
    ]),
  ]));

  const list = el('div', { class: 'entity-list' });
  if (!employees.length) {
    list.appendChild(el('div', { class: 'empty', text: 'В этом ПВЗ сотрудников пока нет' }));
  } else {
    employees
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      .forEach((employee) => {
        const monthRow = employeeMonthRow(employee.id, selectedPvzId, visibleMonth);
        list.appendChild(el('div', { class: 'entity-card' }, [
          el('div', {}, [
            el('div', { class: 'entity-title', text: employee.name }),
            el('div', { class: 'entity-sub', text: `В этом месяце: ${monthRow.hours} ч · ${money(monthRow.accrued)}` }),
          ]),
          el('div', { class: 'entity-actions' }, [
            el('button', { class: 'btn small ghost', type: 'button', onclick: () => renameEmployee(employee) }, 'Переименовать'),
            el('button', { class: 'btn small danger', type: 'button', onclick: () => deleteEmployee(employee) }, 'Удалить'),
          ]),
        ]));
      });
  }

  panel.appendChild(el('div', { class: 'panel-surface' }, [
    sectionHead('Список сотрудников', ''),
    list,
  ]));
}

async function addEmployee(event) {
  event.preventDefault();
  const input = $('#employeeName');
  const pvzId = $('#employeePvz') ? $('#employeePvz').value : selectedPvzId;
  const name = input.value.trim();
  if (!pvzId) return flash('Выберите ПВЗ', 'err');
  if (!name) return flash('Введите имя сотрудника', 'err');

  try {
    const created = await API.create({ type: 'employee', name, pvzId, token: makeToken() });
    Store.employees.push(created);
    selectedPvzId = pvzId;
    input.value = '';
    renderAll();
    flash('Сотрудник добавлен');
  } catch (error) {
    flash(error.message, 'err');
  }
}

async function renameEmployee(employee) {
  const name = prompt('Имя сотрудника', employee.name);
  if (name === null) return;
  const next = name.trim();
  if (!next) return flash('Введите имя сотрудника', 'err');

  try {
    await API.patch(employee.id, { name: next });
    employee.name = next;
    renderAll();
  } catch (error) {
    flash(error.message, 'err');
  }
}

async function deleteEmployee(employee) {
  if (!confirm(`Удалить сотрудника «${employee.name}»?`)) return;

  try {
    await API.remove(employee.id);
    Store.employees = Store.employees.filter((item) => !sameId(item.id, employee.id));
    renderAll();
  } catch (error) {
    flash(error.message, 'err');
  }
}

function renderSchedule() {
  const panel = $('#panel-schedule');
  panel.innerHTML = '';

  if (!Store.pvz.length) {
    panel.appendChild(el('div', { class: 'panel-surface' }, [
      sectionHead('График', ''),
      el('div', { class: 'empty', text: 'Добавьте ПВЗ и ставку' }),
    ]));
    return;
  }

  const selectedPvz = Store.pvz.find((pvz) => sameId(pvz.id, selectedPvzId)) || Store.pvz[0];
  const employees = Store.employeesForPvz(selectedPvz.id);
  const payroll = monthPayroll(selectedPvz.id, visibleMonth);
  const weekStart = dateToIso(startOfWeek(selectedDate));
  const weekDatesList = weekDates(weekStart);
  const week = weekPayroll(selectedPvz.id, weekStart);

  panel.appendChild(el('div', { class: 'panel-surface schedule-top' }, [
    sectionHead('График и выплаты', `${selectedPvz.name} · ставка ${money(Store.pvzRate(selectedPvz.id))}/ч · сотрудников ${employees.length}`),
    el('div', { class: 'toolbar' }, [
      field('ПВЗ', el('select', {
        id: 'schedulePvz',
        onchange: (event) => {
          selectedPvzId = event.target.value;
          renderAll();
        },
      }, Store.pvz.map((pvz) => el('option', {
        value: pvz.id,
        selected: sameId(pvz.id, selectedPvz.id) ? '' : null,
      }, pvz.name)))),
      field('Месяц', el('input', {
        id: 'scheduleMonth',
        type: 'month',
        value: visibleMonth,
        onchange: (event) => changeMonth(event.target.value),
      })),
      el('div', { class: 'month-nav' }, [
        el('button', { class: 'icon-btn', type: 'button', title: 'Предыдущий месяц', onclick: () => shiftMonth(-1) }, '‹'),
        el('button', { class: 'icon-btn', type: 'button', title: 'Следующий месяц', onclick: () => shiftMonth(1) }, '›'),
      ]),
    ]),
  ]));

  panel.appendChild(el('div', { class: 'calendar-shell' }, [
    renderCalendar(selectedPvz.id),
    renderMonthTotals(payroll),
  ]));

  panel.appendChild(renderWeekPanel(selectedPvz.id));
  panel.appendChild(renderEmployeePayroll(week, `${formatShortDate(weekDatesList[0])} - ${formatShortDate(weekDatesList[6])}`));
}

function renderCalendar(pvzId) {
  const grid = el('div', { class: 'calendar-grid' });
  const { first, daysInMonth } = monthMeta(visibleMonth);
  const mondayOffset = (first.getDay() + 6) % 7;
  const gridStart = addDays(first, -mondayOffset);
  const visibleCells = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;

  for (let i = 0; i < visibleCells; i += 1) {
    const date = addDays(gridStart, i);
    const iso = dateToIso(date);
    const inMonth = iso.startsWith(visibleMonth);
    const coverage = coverageForDate(pvzId, iso);
    const shifts = shiftsForDate(pvzId, iso);
    const payment = Store.paymentForDay(pvzId, iso);
    const dayState = dayIsComplete(pvzId, iso, coverage) ? 'complete' : coverage.covered > 0 ? 'partial' : 'empty-day';
    const ranges = shifts.map((shift) => hourRange(shift.start, shift.end));
    const shownRanges = ranges.slice(0, 3);

    grid.appendChild(el('button', {
      class: `day-cell ${dayState} ${payment ? 'paid-day' : ''} ${inMonth ? '' : 'outside'}`,
      type: 'button',
      onclick: () => openDayModal(iso),
      title: `${formatFullDate(iso)} · ${ranges.join(', ') || 'нет смен'}`,
    }, [
      el('div', { class: 'day-number', text: String(date.getDate()) }),
      el('div', { class: 'day-times' }, shownRanges.length
        ? shownRanges.map((range) => el('span', { text: range }))
        : el('span', { class: 'muted', text: '—' })),
      ranges.length > 3 ? el('div', { class: 'day-more', text: `+${ranges.length - 3}` }) : null,
      payment ? el('div', { class: 'paid-mark', text: 'Оплачено' }) : null,
    ]));
  }

  return el('div', {}, [
    el('div', { class: 'weekday-grid' }, WEEKDAYS.map((day) => el('div', { class: 'weekday', text: day }))),
    grid,
  ]);
}

function renderMonthTotals(payroll) {
  return el('div', { class: 'month-footer' }, [
    el('div', { class: 'money-cards' }, [
      moneyCard('Выплачено', payroll.paid, 'paid'),
      moneyCard('К выплате', payroll.unpaid, payroll.unpaid > 0 ? 'due' : 'paid'),
    ]),
  ]);
}

function moneyCard(label, amount, kind) {
  return el('div', { class: `money-card ${kind}` }, [
    el('span', { text: label }),
    el('b', { text: money(amount) }),
  ]);
}

function renderWeekPanel(pvzId) {
  const weekStartDate = startOfWeek(selectedDate);
  const weekStart = dateToIso(weekStartDate);
  const dates = weekDates(weekStart);
  const week = weekPayroll(pvzId, weekStart);

  return el('div', { class: 'panel-surface week-panel' }, [
    el('div', { class: 'week-head' }, [
      el('div', {}, [
        el('h2', { text: 'Неделя' }),
        el('div', { class: 'sub', text: `${formatShortDate(dates[0])} - ${formatShortDate(dates[6])}` }),
      ]),
      el('div', { class: 'week-head-actions' }, [
        el('div', { class: 'week-nav' }, [
          el('button', { class: 'icon-btn', type: 'button', title: 'Предыдущая неделя', onclick: () => shiftWeek(-1) }, '‹'),
          el('button', { class: 'icon-btn', type: 'button', title: 'Следующая неделя', onclick: () => shiftWeek(1) }, '›'),
        ]),
        el('button', {
          class: 'btn primary',
          type: 'button',
          disabled: week.unpaidDays ? null : 'disabled',
          onclick: () => payWeek(pvzId, weekStart),
        }, week.unpaidDays ? 'Оплатить неделю' : 'Неделя оплачена'),
      ]),
    ]),
    el('div', { class: 'week-list' }, dates.map((date, index) => renderWeekDay(pvzId, date, index))),
  ]);
}

function renderWeekDay(pvzId, date, index) {
  const shifts = shiftsForDate(pvzId, date);
  const coverage = coverageForDate(pvzId, date);
  const payment = Store.paymentForDay(pvzId, date);
  const state = dayIsComplete(pvzId, date, coverage) ? 'complete' : coverage.covered > 0 ? 'partial' : 'empty-day';
  const shiftText = shifts.length
    ? shifts.map((shift) => `${hourRange(shift.start, shift.end)} ${Store.employeeName(shift.employeeId)}`).join(', ')
    : 'Нет смен';

  return el('button', {
    class: `week-day-card ${state} ${payment ? 'paid-day' : ''}`,
    type: 'button',
    onclick: () => openDayModal(date),
  }, [
    el('div', { class: 'week-date-box' }, [
      el('span', { text: WEEKDAYS[index] }),
      el('b', { text: date.slice(-2) }),
    ]),
    el('div', { class: 'week-shifts' }, [
      el('div', { text: shiftText }),
      payment ? el('small', { text: 'Оплачено' }) : null,
    ]),
  ]);
}

function renderEmployeePayroll(payroll, periodText) {
  const rows = payroll.rows.filter((row) => row.hours > 0);
  return el('div', { class: 'panel-surface payroll-panel' }, [
    sectionHead('Зарплаты сотрудников', `${periodText} · ${rows.length} сотрудников`),
    rows.length ? el('div', { class: 'payroll-list' }, rows.map((row) => el('div', { class: 'payroll-row' }, [
      el('div', {}, [
        el('div', { class: 'entity-title', text: row.name }),
        el('div', { class: 'entity-sub', text: `${row.hours} ч` }),
      ]),
      el('div', { class: 'payroll-cell paid' }, [
        el('span', { text: 'Выплачено' }),
        el('b', { text: money(row.paid) }),
      ]),
      el('div', { class: 'payroll-cell due' }, [
        el('span', { text: 'К выплате' }),
        el('b', { text: money(row.unpaid) }),
      ]),
    ]))) : el('div', { class: 'empty', text: 'На этой неделе смен пока нет' }),
  ]);
}

function openDayModal(iso) {
  selectedDate = iso;
  visibleMonth = iso.slice(0, 7);
  activeModalDate = iso;
  renderAll();
  renderDayModal();
}

function closeDayModal() {
  const old = $('#dayModal');
  if (old) old.remove();
  activeModalDate = null;
  document.body.classList.remove('modal-open');
}

function renderDayModal() {
  const old = $('#dayModal');
  if (old) old.remove();
  if (!activeModalDate || !selectedPvzId) return;

  const pvz = Store.pvz.find((item) => sameId(item.id, selectedPvzId));
  if (!pvz) return;

  const shifts = shiftsForDate(pvz.id, activeModalDate);
  const employees = Store.employeesForPvz(pvz.id);
  const coverage = coverageForDate(pvz.id, activeModalDate);
  const inputGaps = inputGapsForDate(pvz.id, activeModalDate, coverage);
  const defaults = defaultShiftHours(inputGaps);
  const dayPaid = Boolean(Store.paymentForDay(pvz.id, activeModalDate));
  const canAddShift = inputGaps.length > 0 && !dayPaid && employees.length > 0;
  const addBlockedText = dayPaid
    ? 'День уже оплачен, изменения закрыты'
    : !employees.length
      ? 'Добавьте сотрудников для этого ПВЗ'
      : 'Рабочий день 8-21 уже полностью заполнен';

  const modal = el('div', {
    id: 'dayModal',
    class: 'modal-backdrop',
    onclick: (event) => {
      if (event.target.id === 'dayModal') closeDayModal();
    },
  }, el('div', { class: 'modal-panel' }, [
    el('div', { class: 'modal-head' }, [
      el('div', {}, [
        el('h2', { text: formatFullDate(activeModalDate) }),
        el('div', { class: 'sub', text: pvz.name }),
      ]),
      el('button', { class: 'icon-btn', type: 'button', title: 'Закрыть', onclick: closeDayModal }, '×'),
    ]),

    shifts.length ? renderModalShiftList(shifts, pvz.id, !dayPaid) : el('div', { class: 'empty compact', text: 'Смен в этот день нет' }),

    canAddShift ? renderQuickTimes(inputGaps) : el('div', { class: 'empty compact', text: addBlockedText }),

    el('div', { id: 'modalMsg', class: 'modal-msg' }),

    canAddShift ? el('form', { class: 'modal-form', onsubmit: addShift }, [
      field('Сотрудник', el('select', { id: 'shiftEmployee' },
        employees
          .slice()
          .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
          .map((employee) => el('option', { value: employee.id }, employee.name)))),
      field('С', el('input', { id: 'shiftStart', type: 'number', min: String(WORK_START_HOUR), max: String(WORK_END_HOUR - 1), step: '1', inputmode: 'numeric', value: String(defaults.start), oninput: updateQuickTimeHints })),
      field('До', el('input', { id: 'shiftEnd', type: 'number', min: String(WORK_START_HOUR + 1), max: String(WORK_END_HOUR), step: '1', inputmode: 'numeric', value: String(defaults.end), oninput: updateQuickTimeHints })),
      el('button', { class: 'btn primary', type: 'submit' }, '+ Добавить'),
    ]) : null,
  ]));

  document.body.appendChild(modal);
  document.body.classList.add('modal-open');
}

function renderModalShiftList(shifts, pvzId, canEdit = true) {
  return el('div', { class: 'modal-shifts' }, shifts.map((shift) => {
    return el('div', { class: 'modal-shift' }, [
      el('div', {}, [
        el('b', { text: Store.employeeName(shift.employeeId) }),
        el('span', { text: hourRange(shift.start, shift.end) }),
      ]),
      canEdit ? el('button', { class: 'btn small danger', type: 'button', onclick: () => deleteShift(shift) }, 'Удалить') : null,
    ]);
  }));
}

function renderQuickTimes(gaps) {
  const suggestions = quickTimeSuggestions(gaps);
  if (!suggestions.length) {
    return el('div', { class: 'empty compact', text: 'Свободных подсказок времени нет' });
  }

  return el('div', { id: 'quickTimes', class: 'quick-times' }, suggestions.map(([start, end]) => (
    quickTimeButton(start, end)
  )));
}

function quickTimeSuggestions(gaps) {
  const suggestions = new Map();
  const favorites = [
    [8, 15],
    [15, 21],
    [16, 21],
    [8, 21],
  ];

  const addRange = (start, end) => {
    if (!Number.isInteger(start) || !Number.isInteger(end)) return;
    if (start < WORK_START_HOUR || end > WORK_END_HOUR || end <= start) return;
    const key = `${start}-${end}`;
    if (!suggestions.has(key)) suggestions.set(key, [start, end]);
  };

  gaps.forEach((gap) => {
    const gapStart = Math.ceil(gap.start / 60);
    const gapEnd = Math.floor(gap.end / 60);
    if (gapEnd <= gapStart) return;

    favorites.forEach(([start, end]) => {
      if (start >= gapStart && end <= gapEnd) addRange(start, end);
    });

    addRange(gapStart, gapEnd);

    [15, 16].forEach((split) => {
      if (split > gapStart && split < gapEnd) {
        addRange(gapStart, split);
        addRange(split, gapEnd);
      }
    });
  });

  return [...suggestions.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function quickTimeButton(start, end) {
  return el('button', {
    class: 'quick-time',
    type: 'button',
    'data-start': start,
    'data-end': end,
    onclick: () => fillShiftHours(start, end),
  }, `${start}-${end}`);
}

function fillShiftHours(start, end) {
  const startInput = $('#shiftStart');
  const endInput = $('#shiftEnd');
  if (!startInput || !endInput) return;
  startInput.value = String(start);
  endInput.value = String(end);
  updateQuickTimeHints();
}

function updateQuickTimeHints() {
  const startInput = $('#shiftStart');
  const endInput = $('#shiftEnd');
  if (!startInput || !endInput || !activeModalDate || !selectedPvzId) return;

  let startHour = Number(startInput.value);
  let endHour = Number(endInput.value);

  const normalized = normalizeManualHours(selectedPvzId, activeModalDate, startHour, endHour);
  if (normalized.changed) {
    startHour = normalized.startHour;
    endHour = normalized.endHour;
    startInput.value = String(startHour);
    endInput.value = String(endHour);
  }

  document.querySelectorAll('.quick-time').forEach((button) => {
    button.classList.toggle(
      'active',
      Number(button.dataset.start) === startHour && Number(button.dataset.end) === endHour
    );
  });

  if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) {
    clearModalFlash();
    return;
  }

  if (startHour < WORK_START_HOUR || endHour > WORK_END_HOUR || endHour <= startHour) {
    clearModalFlash();
    return;
  }

  const fitError = shiftFitError(selectedPvzId, activeModalDate, startHour * 60, endHour * 60);
  if (fitError) modalFlash(fitError);
  else clearModalFlash();
}

function clearModalFlash() {
  const box = $('#modalMsg');
  if (box) box.innerHTML = '';
}

async function addShift(event) {
  event.preventDefault();
  const date = activeModalDate || selectedDate;
  const employeeId = $('#shiftEmployee').value;
  const startInput = $('#shiftStart');
  const endInput = $('#shiftEnd');
  let startHour = Number(startInput.value);
  let endHour = Number(endInput.value);

  const normalized = normalizeManualHours(selectedPvzId, date, startHour, endHour);
  if (normalized.changed) {
    startHour = normalized.startHour;
    endHour = normalized.endHour;
    startInput.value = String(startHour);
    endInput.value = String(endHour);
  }

  if (!selectedPvzId) return modalFlash('Выберите ПВЗ');
  if (!employeeId) return modalFlash('Выберите сотрудника');
  if (!Store.employeeBelongsToPvz(employeeId, selectedPvzId)) return modalFlash('Выберите сотрудника этого ПВЗ');
  if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) return modalFlash('Время указывается целыми часами');
  if (startHour < WORK_START_HOUR || endHour > WORK_END_HOUR) return modalFlash('Рабочее время: 8-21');
  if (endHour <= startHour) return modalFlash('Конец должен быть позже начала');

  const fitError = shiftFitError(selectedPvzId, date, startHour * 60, endHour * 60);
  if (fitError) return modalFlash(fitError);

  try {
    const created = await API.create({
      type: 'shift',
      pvzId: selectedPvzId,
      employeeId,
      date,
      start: startHour * 60,
      end: endHour * 60,
      status: 'approved',
      submittedBy: 'admin',
    });
    Store.shifts.push(created);
    renderAll();
    if (activeModalDate) renderDayModal();
    flash('Смена добавлена');
  } catch (error) {
    modalFlash(error.message);
  }
}

async function deleteShift(shift) {
  if (Store.paymentForDay(shift.pvzId, shift.date)) {
    return flash('Этот день уже оплачен, смены закрыты от изменений', 'err');
  }

  if (!confirm('Удалить смену?')) return;

  try {
    await API.remove(shift.id);
    Store.shifts = Store.shifts.filter((item) => !sameId(item.id, shift.id));
    renderAll();
    if (activeModalDate) renderDayModal();
  } catch (error) {
    flash(error.message, 'err');
  }
}

async function payWeek(pvzId, weekStart) {
  const days = weekDates(weekStart)
    .map((date) => ({ date, amount: dayAmount(pvzId, date), payment: Store.paymentForDay(pvzId, date) }))
    .filter((day) => day.amount > 0 && !day.payment);

  if (!days.length) return flash('Неоплаченных дней в выбранной неделе нет');
  if (!confirm(`Отметить оплаченными ${days.length} дней недели?`)) return;

  try {
    const created = await Promise.all(days.map((day) => API.create({
      type: 'payment',
      pvzId,
      date: day.date,
      amount: day.amount,
      weekStart,
      paidAt: new Date().toISOString(),
    })));
    Store.payments.push(...created);
    renderAll();
    flash('Оплата недели зафиксирована');
  } catch (error) {
    flash(error.message, 'err');
  }
}

function sectionHead(title, meta) {
  return el('div', { class: 'section-head' }, [
    el('h2', { text: title }),
    meta ? el('div', { class: 'section-meta', text: meta }) : null,
  ]);
}

function field(labelText, control) {
  return el('div', {}, [
    el('label', { text: labelText }),
    control,
  ]);
}

function changeMonth(month) {
  if (!month) return;
  visibleMonth = month;
  selectedDate = `${month}-01`;
  renderAll();
}

function shiftMonth(delta) {
  const [year, month] = visibleMonth.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  changeMonth(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`);
}

function shiftWeek(delta) {
  const date = addDays(isoToDate(selectedDate), delta * 7);
  selectedDate = dateToIso(date);
  visibleMonth = selectedDate.slice(0, 7);
  renderAll();
}

function shiftsForDate(pvzId, iso) {
  return Store.shifts
    .filter((shift) => sameId(shift.pvzId, pvzId) && shift.date === iso && shift.status !== 'rejected')
    .sort((a, b) => Number(a.start) - Number(b.start));
}

function shiftFitError(pvzId, iso, start, end) {
  if (Store.paymentForDay(pvzId, iso)) return 'Этот день уже оплачен, смены закрыты от изменений';

  const coverage = coverageForDate(pvzId, iso);
  const inputGaps = inputGapsForDate(pvzId, iso, coverage);
  if (!inputGaps.length) return 'Рабочий день 8-21 уже полностью заполнен';

  const overlaps = shiftsForDate(pvzId, iso).some((shift) => (
    start < Number(shift.end) && end > Number(shift.start)
  ));
  if (overlaps) return 'Это время уже занято другой сменой';

  const firstGap = inputGaps[0];
  if (start !== firstGap.start) return `Сначала заполните с ${hourLabel(firstGap.start)}`;
  if (end > firstGap.end) return 'Смена должна попадать в свободный интервал дня';

  return '';
}

function dayIsComplete(pvzId, iso, coverage = coverageForDate(pvzId, iso)) {
  return inputGapsForDate(pvzId, iso, coverage).length === 0;
}

function inputGapsForDate(pvzId, iso, coverage = coverageForDate(pvzId, iso)) {
  const shifts = shiftsForDate(pvzId, iso);

  return coverage.missing
    .map((gap) => {
      let start = gap.start;
      let end = gap.end;

      if (start > WORK_START && shifts.some((shift) => Number(shift.end) === start)) {
        start += 60;
      }

      if (end < WORK_END && shifts.some((shift) => Number(shift.start) === end)) {
        end -= 60;
      }

      return { start, end };
    })
    .filter((gap) => gap.end > gap.start);
}

function normalizeManualHours(pvzId, iso, startHour, endHour) {
  if (!Number.isInteger(startHour) || !Number.isInteger(endHour)) {
    return { startHour, endHour, changed: false };
  }

  const gaps = inputGapsForDate(pvzId, iso);
  const firstGap = gaps[0];

  if (!firstGap) return { startHour, endHour, changed: false };

  if (startHour * 60 > firstGap.start && startHour * 60 < firstGap.end && endHour * 60 <= firstGap.end) {
    return { startHour: firstGap.start / 60, endHour, changed: true };
  }

  const fitsGap = startHour * 60 === firstGap.start && endHour * 60 <= firstGap.end;

  if (fitsGap) return { startHour, endHour, changed: false };

  for (const gap of [firstGap]) {
    const gapStartHour = gap.start / 60;
    const gapEndHour = gap.end / 60;

    if (startHour === gapStartHour - 1 && endHour > gapStartHour && endHour <= gapEndHour) {
      return { startHour: gapStartHour, endHour, changed: true };
    }

    if (endHour === gapEndHour + 1 && startHour >= gapStartHour && startHour < gapEndHour) {
      return { startHour, endHour: gapEndHour, changed: true };
    }
  }

  return { startHour, endHour, changed: false };
}

function coverageForDate(pvzId, iso) {
  const intervals = shiftsForDate(pvzId, iso)
    .map((shift) => ({
      start: Math.max(Number(shift.start), WORK_START),
      end: Math.min(Number(shift.end), WORK_END),
    }))
    .filter((interval) => interval.end > interval.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  intervals.forEach((interval) => {
    const last = merged[merged.length - 1];
    if (!last || interval.start > last.end) {
      merged.push({ ...interval });
    } else {
      last.end = Math.max(last.end, interval.end);
    }
  });

  const missing = [];
  let cursor = WORK_START;
  merged.forEach((interval) => {
    if (interval.start > cursor) missing.push({ start: cursor, end: interval.start });
    cursor = Math.max(cursor, interval.end);
  });
  if (cursor < WORK_END) missing.push({ start: cursor, end: WORK_END });

  const covered = merged.reduce((sum, interval) => sum + T.hours(interval.start, interval.end), 0);
  return {
    covered: Math.round(covered * 100) / 100,
    complete: missing.length === 0,
    missing,
  };
}

function defaultShiftHours(gaps) {
  const gap = gaps[0];
  if (!gap) return { start: WORK_START_HOUR, end: WORK_END_HOUR };

  const start = Math.max(WORK_START_HOUR, Math.ceil(gap.start / 60));
  const end = Math.min(WORK_END_HOUR, Math.floor(gap.end / 60));
  if (end > start) return { start, end };
  return { start: WORK_START_HOUR, end: WORK_END_HOUR };
}

function dayAmount(pvzId, iso) {
  const rate = Store.pvzRate(pvzId);
  return shiftsForDate(pvzId, iso).reduce((sum, shift) => sum + shiftAmount(shift, pvzId, rate), 0);
}

function shiftAmount(shift, pvzId, knownRate) {
  const rate = knownRate === undefined ? Store.pvzRate(pvzId) : knownRate;
  return T.hours(Number(shift.start), Number(shift.end)) * rate;
}

function monthPayroll(pvzId, monthValue) {
  const rows = new Map();
  let accrued = 0;
  let paid = 0;
  let unpaid = 0;
  let paidDays = 0;
  let unpaidDays = 0;

  monthDates(monthValue).forEach((date) => {
    const shifts = shiftsForDate(pvzId, date);
    const payment = Store.paymentForDay(pvzId, date);
    const dateAmount = dayAmount(pvzId, date);

    if (dateAmount > 0) {
      accrued += dateAmount;
      if (payment) {
        paid += dateAmount;
        paidDays += 1;
      } else {
        unpaid += dateAmount;
        unpaidDays += 1;
      }
    }

    shifts.forEach((shift) => {
      const employee = Store.employee(shift.employeeId);
      const employeeId = String(shift.employeeId);
      const amount = shiftAmount(shift, pvzId);
      if (!rows.has(employeeId)) {
        rows.set(employeeId, {
          employeeId,
          name: employee ? employee.name : '—',
          hours: 0,
          accrued: 0,
          paid: 0,
          unpaid: 0,
        });
      }

      const row = rows.get(employeeId);
      row.hours += T.hours(Number(shift.start), Number(shift.end));
      row.accrued += amount;
      if (payment) row.paid += amount;
      else row.unpaid += amount;
    });
  });

  const preparedRows = [...rows.values()]
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    .map((row) => ({
      ...row,
      hours: round2(row.hours),
      accrued: Math.round(row.accrued),
      paid: Math.round(row.paid),
      unpaid: Math.round(row.unpaid),
    }));

  return {
    accrued: Math.round(accrued),
    paid: Math.round(paid),
    unpaid: Math.round(unpaid),
    paidDays,
    unpaidDays,
    rows: preparedRows,
  };
}

function weekPayroll(pvzId, weekStart) {
  const rows = new Map();
  let accrued = 0;
  let paid = 0;
  let unpaid = 0;
  let paidDays = 0;
  let unpaidDays = 0;

  weekDates(weekStart).forEach((date) => {
    const shifts = shiftsForDate(pvzId, date);
    const payment = Store.paymentForDay(pvzId, date);
    const dateAmount = dayAmount(pvzId, date);

    if (dateAmount > 0) {
      accrued += dateAmount;
      if (payment) {
        paid += dateAmount;
        paidDays += 1;
      } else {
        unpaid += dateAmount;
        unpaidDays += 1;
      }
    }

    shifts.forEach((shift) => {
      const employee = Store.employee(shift.employeeId);
      const employeeId = String(shift.employeeId);
      const amount = shiftAmount(shift, pvzId);
      if (!rows.has(employeeId)) {
        rows.set(employeeId, {
          employeeId,
          name: employee ? employee.name : '—',
          hours: 0,
          accrued: 0,
          paid: 0,
          unpaid: 0,
        });
      }

      const row = rows.get(employeeId);
      row.hours += T.hours(Number(shift.start), Number(shift.end));
      row.accrued += amount;
      if (payment) row.paid += amount;
      else row.unpaid += amount;
    });
  });

  return {
    accrued: Math.round(accrued),
    paid: Math.round(paid),
    unpaid: Math.round(unpaid),
    paidDays,
    unpaidDays,
    rows: [...rows.values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      .map((row) => ({
        ...row,
        hours: round2(row.hours),
        accrued: Math.round(row.accrued),
        paid: Math.round(row.paid),
        unpaid: Math.round(row.unpaid),
      })),
  };
}

function employeeMonthRow(employeeId, pvzId, monthValue) {
  if (!pvzId) return { hours: 0, accrued: 0 };
  const payroll = monthPayroll(pvzId, monthValue);
  return payroll.rows.find((row) => sameId(row.employeeId, employeeId)) || { hours: 0, accrued: 0 };
}

function monthDates(monthValue) {
  const { year, month, daysInMonth } = monthMeta(monthValue);
  return Array.from({ length: daysInMonth }, (_, index) => (
    `${year}-${String(month).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`
  ));
}

function weekDates(weekStart) {
  const start = isoToDate(weekStart);
  return Array.from({ length: 7 }, (_, index) => dateToIso(addDays(start, index)));
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function money(value) {
  return new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: 0,
  }).format(Math.round(Number(value) || 0)) + ' ₽';
}

function hourRange(start, end) {
  return `${hourLabel(start)}-${hourLabel(end)}`;
}

function hourLabel(minutes) {
  const hours = Math.floor(Number(minutes) / 60);
  const rest = Number(minutes) % 60;
  if (!rest) return String(hours);
  return `${hours}:${String(rest).padStart(2, '0')}`;
}

function monthMeta(monthValue) {
  const [year, month] = monthValue.split('-').map(Number);
  const first = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  return { year, month, first, daysInMonth };
}

function dateToIso(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function addDays(date, count) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + count);
  return copy;
}

function startOfWeek(iso) {
  const date = isoToDate(iso);
  const offset = (date.getDay() + 6) % 7;
  return addDays(date, -offset);
}

function isoToDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function formatFullDate(iso) {
  const date = isoToDate(iso);
  return `${date.getDate()} ${monthName(date.getMonth())}, ${WEEKDAYS[(date.getDay() + 6) % 7]}`;
}

function formatShortDate(iso) {
  const date = isoToDate(iso);
  return `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthName(index) {
  const forms = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  return forms[index];
}

initAuth();

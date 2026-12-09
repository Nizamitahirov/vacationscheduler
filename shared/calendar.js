// shared/calendar.js — İstehsalat təqvimi: iş/qeyri-iş günləri, məzuniyyət günlərinin sayı
import { addDays, dow, eachDay } from './dates.js';

/** Default seed: Azərbaycan 2026 (Nazirlər Kabinetinin qərarı ilə yoxlanmalı) və 2027 (təxmini) */
export const SEED_CALENDARS = {
  2026: {
    year: 2026, verified: false,
    decreeRef: 'Nazirlər Kabinetinin 2025-12-02 tarixli 362 nömrəli Qərarı (dini bayramlar); Əmək Məcəlləsi, m.105',
    days: {
      '2026-01-01': { type: 'holiday', nameAz: 'Yeni il', nameEn: 'New Year' },
      '2026-01-02': { type: 'holiday', nameAz: 'Yeni il', nameEn: 'New Year' },
      '2026-01-20': { type: 'mourning', nameAz: 'Ümumxalq Hüzn Günü', nameEn: 'National Mourning Day' },
      '2026-03-08': { type: 'holiday', nameAz: 'Qadınlar günü', nameEn: "Women's Day" },
      '2026-03-09': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət (8 mart)', nameEn: 'Transferred day off (8 Mar)' },
      '2026-03-20': { type: 'holiday', nameAz: 'Novruz / Ramazan bayramı', nameEn: 'Novruz / Ramadan Eid' },
      '2026-03-21': { type: 'holiday', nameAz: 'Novruz / Ramazan bayramı', nameEn: 'Novruz / Ramadan Eid' },
      '2026-03-22': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2026-03-23': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2026-03-24': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2026-03-25': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2026-03-26': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2026-03-27': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2026-03-30': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2026-05-09': { type: 'holiday', nameAz: 'Faşizm üzərində qələbə günü', nameEn: 'Victory over Fascism Day' },
      '2026-05-11': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət (9 may)', nameEn: 'Transferred day off (9 May)' },
      '2026-05-27': { type: 'holiday', nameAz: 'Qurban bayramı', nameEn: 'Eid al-Adha' },
      '2026-05-28': { type: 'holiday', nameAz: 'Qurban bayramı / Müstəqillik günü', nameEn: 'Eid al-Adha / Independence Day' },
      '2026-05-29': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2026-06-15': { type: 'holiday', nameAz: 'Milli Qurtuluş günü', nameEn: 'National Salvation Day' },
      '2026-06-26': { type: 'holiday', nameAz: 'Silahlı Qüvvələr günü', nameEn: 'Armed Forces Day' },
      '2026-11-08': { type: 'holiday', nameAz: 'Zəfər günü', nameEn: 'Victory Day' },
      '2026-11-09': { type: 'holiday', nameAz: 'Dövlət Bayrağı günü', nameEn: 'National Flag Day' },
      '2026-11-10': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət (8 noyabr)', nameEn: 'Transferred day off (8 Nov)' },
      '2026-12-31': { type: 'holiday', nameAz: 'Həmrəylik günü', nameEn: 'Solidarity Day' },
    },
  },
  2027: {
    year: 2027, verified: false,
    decreeRef: 'TƏXMİNİ — dini bayram tarixləri və köçürmələr Nazirlər Kabinetinin 2027 qərarı ilə dəqiqləşdirilməlidir',
    days: {
      '2027-01-01': { type: 'holiday', nameAz: 'Yeni il', nameEn: 'New Year' },
      '2027-01-02': { type: 'holiday', nameAz: 'Yeni il', nameEn: 'New Year' },
      '2027-01-04': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2027-01-20': { type: 'mourning', nameAz: 'Ümumxalq Hüzn Günü', nameEn: 'National Mourning Day' },
      '2027-03-08': { type: 'holiday', nameAz: 'Qadınlar günü', nameEn: "Women's Day" },
      '2027-03-09': { type: 'holiday', nameAz: 'Ramazan bayramı (təxmini)', nameEn: 'Ramadan Eid (est.)' },
      '2027-03-10': { type: 'holiday', nameAz: 'Ramazan bayramı (təxmini)', nameEn: 'Ramadan Eid (est.)' },
      '2027-03-20': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2027-03-21': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2027-03-22': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2027-03-23': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2027-03-24': { type: 'holiday', nameAz: 'Novruz bayramı', nameEn: 'Novruz' },
      '2027-03-25': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2027-03-26': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2027-05-09': { type: 'holiday', nameAz: 'Faşizm üzərində qələbə günü', nameEn: 'Victory over Fascism Day' },
      '2027-05-10': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2027-05-16': { type: 'holiday', nameAz: 'Qurban bayramı (təxmini)', nameEn: 'Eid al-Adha (est.)' },
      '2027-05-17': { type: 'holiday', nameAz: 'Qurban bayramı (təxmini)', nameEn: 'Eid al-Adha (est.)' },
      '2027-05-18': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2027-05-28': { type: 'holiday', nameAz: 'Müstəqillik günü', nameEn: 'Independence Day' },
      '2027-06-15': { type: 'holiday', nameAz: 'Milli Qurtuluş günü', nameEn: 'National Salvation Day' },
      '2027-06-26': { type: 'holiday', nameAz: 'Silahlı Qüvvələr günü', nameEn: 'Armed Forces Day' },
      '2027-06-28': { type: 'nonworking_transfer', nameAz: 'Köçürülmüş istirahət', nameEn: 'Transferred day off' },
      '2027-11-08': { type: 'holiday', nameAz: 'Zəfər günü', nameEn: 'Victory Day' },
      '2027-11-09': { type: 'holiday', nameAz: 'Dövlət Bayrağı günü', nameEn: 'National Flag Day' },
      '2027-12-31': { type: 'holiday', nameAz: 'Həmrəylik günü', nameEn: 'Solidarity Day' },
    },
  },
};

export const DAY_TYPES = ['holiday', 'mourning', 'nonworking_transfer', 'working_transfer', 'preholiday_short'];

/**
 * @param {Object<string,{days:Object}>} calendars  il → calendar sənədi
 * @param {{weekend?:number[], excludeFromLeaveTypes?:string[]}} opts
 */
export function makeCalendar(calendars, opts = {}) {
  const weekend = opts.weekend || [6, 0];
  const exclude = opts.excludeFromLeaveTypes || ['holiday', 'mourning', 'nonworking_transfer'];
  const days = {};
  for (const c of Object.values(calendars || {})) Object.assign(days, c.days || {});
  const info = (d) => days[d] || null;
  const isWeekend = (d) => weekend.includes(dow(d));
  const isWorkingDay = (d) => {
    const i = info(d);
    if (i && i.type === 'working_transfer') return true;
    if (i && ['holiday', 'mourning', 'nonworking_transfer'].includes(i.type)) return false;
    return !isWeekend(d);
  };
  /** Məzuniyyət günlərinə daxil edilmir (bayram və s.) */
  const isExcluded = (d) => { const i = info(d); return !!(i && exclude.includes(i.type)); };
  const countLeaveDays = (start, end) => { let n = 0; eachDay(start, end, (d) => { if (!isExcluded(d)) n++; }); return n; };
  const endDateFor = (start, leaveDays) => {
    let d = start; let n = 0; let guard = 0;
    while (true) { if (!isExcluded(d)) { n++; if (n >= leaveDays) return d; } d = addDays(d, 1); if (++guard > 2000) throw new Error('endDateFor overflow'); }
  };
  const nextWorkingDay = (d) => { let x = d; while (!isWorkingDay(x)) x = addDays(x, 1); return x; };
  const prevWorkingDay = (d) => { let x = d; while (!isWorkingDay(x)) x = addDays(x, -1); return x; };
  const excludedBetween = (start, end) => { const r = []; eachDay(start, end, (d) => { if (isExcluded(d)) r.push({ date: d, ...info(d) }); }); return r; };
  const workingStats = (year) => {
    const months = Array.from({ length: 12 }, () => ({ working: 0, hours: 0 }));
    eachDay(`${year}-01-01`, `${year}-12-31`, (d) => {
      if (isWorkingDay(d)) { const m = Number(d.slice(5, 7)) - 1; months[m].working++; months[m].hours += 8 - (info(d)?.type === 'preholiday_short' ? 1 : 0); }
    });
    return months;
  };
  return { info, isWeekend, isWorkingDay, isExcluded, countLeaveDays, endDateFor, nextWorkingDay, prevWorkingDay, excludedBetween, workingStats, years: Object.keys(calendars || {}) };
}

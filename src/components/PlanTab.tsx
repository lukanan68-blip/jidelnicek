import { useEffect, useMemo, useRef, useState } from 'react';
import { INGREDIENT_MAP, STAPLE_IDS, UNIT_LABEL } from '../data/ingredients';
import { dishIcon, iconOf } from '../data/icons';
import { FAST, HOUR, HOUR_HALF, RECIPE_MAP, difficulty, type Recipe } from '../data/recipes';
import { addDays, agoLabel, daysBetween, dnyLabel, lidiLabel, fmtAmount, fmtKc, fmtKcFine, fmtPrice, formatDay, formatShort, inStore, uid } from '../lib/format';
import {
  amountCost,
  buildLast,
  mealIngredients,
  mealMult,
  packInfo,
  planCost,
  mealPricesByStore,
  planMealCost,
  searchRecipes,
  whereToBuy,
  type PriceFns,
} from '../lib/planner';
import { HavePicker } from './HavePicker';
import { PriceLines } from './PriceLines';
import { StoreBadge } from './StoreBadge';
import { StoreSelect } from './StoreSelect';
import navrhImg from '../assets/prekvapeni_jidlo.gif';
import { SLOT_ICON, SLOT_LABEL, SLOT_ORDER, type HistoryEntry, type Plan, type PlanMeal, type Settings } from '../lib/types';

interface Props {
  settings: Settings;
  setSettings: (fn: (s: Settings) => Settings) => void;
  plan: Plan | null;
  history: HistoryEntry[];
  setHistory: (fn: (h: HistoryEntry[]) => HistoryEntry[]) => void;
  pf: PriceFns;
  /** Ceny ve všech obchodech, pro porovnání jídla po obchodech. */
  pfAll: PriceFns;
  today: string;
  shopStore: string;
  setShopStore: (store: string) => void;
  storesWithDeals: string[];
  toggleHave: (id: string) => void;
  have: string[];
  clearHave: () => void;
  onGenerate: () => void;
  onChoose: (dayIdx: number, mealIdx: number, altIdx: number) => void;
  onPick: (dayIdx: number, mealIdx: number, recipeId: string, sideId?: string) => void;
  onMore: (dayIdx: number, mealIdx: number) => void;
  goTo: (tab: 'history') => void;
}

export function PlanTab({ settings, setSettings, plan, history, setHistory, pf, pfAll, today, shopStore, setShopStore, storesWithDeals, toggleHave, have, clearHave, onGenerate, onChoose, onPick, onMore, goTo }: Props) {
  const total = plan ? planCost(plan, pf) : 0;
  const baseTotal = plan ? planCost(plan, { ...pf, eff: pf.base }) : 0;
  const saved = baseTotal - total;
  const hasBudget = plan ? plan.settings.useBudget !== false : true;
  const hasDate = plan ? plan.settings.useDate !== false : true;
  const over = plan && hasBudget ? total > plan.settings.budget + 0.5 : false;
  const anySlot = SLOT_ORDER.some((s) => settings.slots[s]);
  const D = settings.duration;
  /** „Do 35 min“, „do hodiny“ a „do 1,5 hodiny“ se vzájemně vylučují (každá už zahrnuje kratší jídla). */
  const setLimit = (key: 'fast' | 'short' | 'mid', on: boolean) =>
    setSettings((s) => ({
      ...s,
      duration: { ...s.duration, fast: false, short: false, mid: false, [key]: on },
    }));
  const anyDuration = D.fast || D.short || !!D.mid || !!D.xlong;
  const allDurations = !!D.mid && !!D.xlong;
  const hasMains = settings.slots.lunch || settings.slots.dinner;
  const people = settings.people ?? 2;
  const filtersActive = settings.noMeat || !allDurations;
  // co z tvých zásob se v návrhu spotřebuje
  const inPlan = new Set<string>();
  for (const day of plan?.days ?? [])
    for (const m of day.meals) {
      if (m.leftover) continue;
      for (const [id] of mealIngredients(RECIPE_MAP[m.recipeId], m.sideId)) inPlan.add(id);
    }
  const usedHave = have.filter((id) => inPlan.has(id));
  const unusedHave = have.filter((id) => !inPlan.has(id));

  return (
    <div className="stack">
      <HavePicker have={have} toggleHave={toggleHave} clearHave={clearHave} />

      <section className="card">
        <h2>Zadání</h2>
        <div className="fsec first" role="group" aria-label="Pro kolik lidí">
          <div className="fsec-title">👥 Pro kolik lidí</div>
          <label className="field-wide">
            <select
              value={people}
              onChange={(e) => {
                const n = Number(e.target.value);
                // rozpočet se přepočítá úměrně počtu lidí
                setSettings((s) => ({ ...s, people: n, budget: Math.max(0, Math.round(((s.budget * n) / (s.people ?? 2)) / 10) * 10) }));
              }}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? '1 člověk' : lidiLabel(n)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="fsec">
        <div className="fsec-title">📅 💰 Počet dní, rozpočet a datum</div>
        <div className="grid2">
          <label>
            Počet dní
            <select
              value={settings.days}
              onChange={(e) => setSettings((s) => ({ ...s, days: Number(e.target.value) }))}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="field">
            <label>
              Rozpočet pro {lidiLabel(people)} (Kč)
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={10}
                disabled={!settings.useBudget}
                value={settings.budget}
                onChange={(e) => setSettings((s) => ({ ...s, budget: Math.max(0, Number(e.target.value)) }))}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={!settings.useBudget}
                onChange={(e) => setSettings((s) => ({ ...s, useBudget: !e.target.checked }))}
              />
              Bez rozpočtu
            </label>
          </div>
          <div className="field">
            <label>
              Začátek
              <input
                type="date"
                disabled={!settings.useDate}
                value={settings.startDate}
                onChange={(e) => e.target.value && setSettings((s) => ({ ...s, startDate: e.target.value }))}
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={!settings.useDate}
                onChange={(e) => setSettings((s) => ({ ...s, useDate: !e.target.checked }))}
              />
              Bez data
            </label>
          </div>
        </div>
        </div>

        <div className="fsec">
          <div className="fsec-title">
            Kde nakupuješ
            <span className="fsec-logos">
              <StoreBadge store="Albert" />
              <StoreBadge store="Lidl" />
              <StoreBadge store="Kaufland" />
            </span>
          </div>
          <label className="field-wide">
            <StoreSelect value={shopStore} onChange={setShopStore} withDeals={storesWithDeals} />
          </label>
        </div>

        <div className="fsec" role="group" aria-label="Co plánovat">
          <div className="fsec-title">🍽️ Co plánovat</div>
          <div className="chips">
            {SLOT_ORDER.map((slot) => (
              <label key={slot} className="check">
                <input
                  type="checkbox"
                  checked={settings.slots[slot]}
                  onChange={(e) => setSettings((s) => ({ ...s, slots: { ...s.slots, [slot]: e.target.checked } }))}
                />
                <span aria-hidden="true">{SLOT_ICON[slot]}</span> {SLOT_LABEL[slot]}
              </label>
            ))}
          </div>
          {settings.slots.dinner && (
            <label className="check">
              <input
                type="checkbox"
                checked={settings.easyDinner !== false}
                onChange={(e) => setSettings((s) => ({ ...s, easyDinner: e.target.checked }))}
              />
              <span>
                Jednoduché večeře
                <small> – saláty, těstovinové saláty, párky, klobásy, sýry, wrapy. Obědy pak bývají vydatnější jídla.</small>
              </span>
            </label>
          )}
        </div>

        {anySlot && (
          <div className="fsec" role="group" aria-label="Vařit stejné jídlo na víc dní">
            <div className="fsec-title">🔁 Vařit stejné jídlo na víc dní</div>
            <div className="grid2">
              {(['breakfast', 'lunch', 'dinner'] as const)
                .filter((slot) => settings.slots[slot])
                .map((slot) => (
                  <label key={slot}>
                    {slot === 'breakfast' ? 'Stejná snídaně na' : slot === 'lunch' ? 'Stejný oběd na' : 'Stejná večeře na'}
                    <select
                      value={settings.repeat[slot]}
                      onChange={(e) =>
                        setSettings((s) => ({
                          ...s,
                          repeat: { ...s.repeat, [slot]: Number(e.target.value) },
                          batch: Number(e.target.value) > 1 && slot !== 'breakfast' ? false : s.batch,
                        }))
                      }
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n === 1 ? 'každý den jiné jídlo' : `${n} ${dnyLabel(n)}`}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
            </div>
            <p className="hint">Jídlo se připraví jednou a další dny se jí zbytky. Suroviny se nakoupí na všechny dny.</p>
            {settings.slots.lunch && settings.slots.dinner && (
            <label className="check">
              <input
                type="checkbox"
                checked={settings.batch}
                disabled={settings.repeat.lunch > 1 || settings.repeat.dinner > 1}
                onChange={(e) => setSettings((s) => ({ ...s, batch: e.target.checked }))}
              />
              <span>
                Večeře je zároveň zítřejší oběd
                <small> – večeře se uvaří na 2 dny a druhý den je z ní oběd</small>
              </span>
            </label>
            )}
          </div>
        )}

        <div className="fsec">
        <div className="fsec-title">🥩 Maso</div>
        <label className="check">
          <input
            type="checkbox"
            checked={settings.noMeat}
            onChange={(e) => setSettings((s) => ({ ...s, noMeat: e.target.checked }))}
          />
          <span>
            Bez masa
            <small> – i bez ryb a šunky, vejce, sýry a luštěniny zůstávají</small>
          </span>
        </label>
        </div>

        {hasMains && (
          <div className="fsec" role="group" aria-label="Délka vaření (obědy a večeře, celkový čas)">
            <div className="fsec-title">⏱️ Délka vaření (obědy a večeře, celkový čas)</div>
            <p className="hint">Vyber nejdelší dobu, kterou chceš vařit. „Nad hodinu a půl“ můžeš přidat k libovolné.</p>
            <div className="chips">
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.duration.fast}
                  onChange={(e) => setLimit('fast', e.target.checked)}
                />
                <span>
                  Jídla do {FAST} minut
                  <small> – rychlá, celkem do {FAST} min</small>
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={settings.duration.short}
                  onChange={(e) => setLimit('short', e.target.checked)}
                />
                <span>
                  Jídla do hodiny
                  <small> – celkem do {HOUR} min</small>
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!settings.duration.mid}
                  onChange={(e) => setLimit('mid', e.target.checked)}
                />
                <span>
                  Jídla do 1,5 hodiny
                  <small> – celkem do {HOUR_HALF} min</small>
                </span>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!settings.duration.xlong}
                  onChange={(e) => setSettings((s) => ({ ...s, duration: { ...s.duration, xlong: e.target.checked } }))}
                />
                <span>
                  Jídla nad hodinu a půl
                  <small> – pečení, dušení, guláše, nad {HOUR_HALF} min</small>
                </span>
              </label>
            </div>
            {!allDurations && (
              <div className="row">
                <button className="mini" onClick={() => setSettings((s) => ({ ...s, duration: { fast: false, short: false, long: false, mid: true, xlong: true } }))}>
                  Smazat filtr délky
                </button>
              </div>
            )}
            {!anyDuration && (
              <p role="alert" className="error">
                Zaškrtni aspoň jednu délku, jinak nemám z čeho vybírat.
              </p>
            )}
          </div>
        )}

        <div className="row fsec">
          {filtersActive && (
            <button
              className="mini"
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  noMeat: false,
                  duration: { fast: false, short: false, long: false, mid: true, xlong: true },
                }))
              }
            >
              Smazat všechny filtry
            </button>
          )}
          <button className="primary" onClick={onGenerate} disabled={!anySlot || (hasMains && !anyDuration)}>
            {plan ? 'Navrhnout znovu' : 'Navrhnout jídelníček'}
          </button>
        </div>
        {history.length === 0 && (
          <p className="hint">
            Tip: napřed si v záložce{' '}
            <button className="link" onClick={() => goTo('history')}>
              Co jsem jedl
            </button>{' '}
            zaznač přílohy a maso z posledních dnů. Podle toho se pak budou střídat.
          </p>
        )}
      </section>

      {plan && (
        <>
          <section className="card navrh">
            <h2 className="navrh-title">Návrh</h2>
            <img className="navrh-img" src={navrhImg} alt="Animace: dárek se otevře a překvapením je jídlo" />
          </section>

          <section className={`card summary ${over ? 'warn' : 'ok'}`} role="status">
            <div className="big">
              Odhad: {fmtKc(total)} {hasBudget && <span>z {fmtKc(plan.settings.budget)}</span>}
            </div>
            {!hasBudget ? (
              <p>
                Bez omezení rozpočtu.
                {saved > 1 && <> Slevy z letáků ušetří asi {fmtKc(saved)}.</>}
              </p>
            ) : over ? (
              <p>
                Za tuhle částku to nevyjde. Nejlevnější plán, který jsem našel, stojí asi {fmtKc(plan.cheapestCost)}.
                Zvedni rozpočet, ubaluj počet jídel (třeba bez snídaní) nebo zadej slevy z letáků.
              </p>
            ) : (
              <p>
                Vejdeš se do rozpočtu, zbývá asi {fmtKc(plan.settings.budget - total)}.
                {saved > 1 && <> Slevy z letáků ušetří asi {fmtKc(saved)}.</>}
              </p>
            )}
          </section>

          {have.length > 0 && (
            <section className="card have-summary">
              <p>
                <b>Z tvých zásob využito:</b>{' '}
                {usedHave.length > 0 ? usedHave.map((id) => `${iconOf(id)} ${INGREDIENT_MAP[id].name.replace(/\s*\(.*\)$/, '')}`).join(', ') : 'nic'}
              </p>
              {unusedHave.length > 0 && (
                <p className="muted">
                  Nevyužito: {unusedHave.map((id) => `${iconOf(id)} ${INGREDIENT_MAP[id].name.replace(/\s*\(.*\)$/, '')}`).join(', ')}.
                  Zkus Navrhnout znovu nebo Najít další recepty u jídel.
                </p>
              )}
            </section>
          )}

          {!!plan.missing && (
            <section className="card summary warn" role="alert">
              <p>
                Pro zvolené filtry nebylo dost receptů, chybí {plan.missing} jídel. Povol i další délku vaření nebo
                vypni Bez masa.
              </p>
            </section>
          )}

          {plan.days.map((day, di) => (
            <section key={day.date} className="card day-card">
              <h3 className="day-title cap">{hasDate ? formatDay(day.date) : `Den ${di + 1}`}</h3>
              <div className="meals">
                {day.meals.map((meal, mi) => (
                  <MealCard
                    key={`${meal.slot}-${mi}`}
                    plan={plan}
                    dayIdx={di}
                    date={day.date}
                    meal={meal}
                    history={history}
                    setHistory={setHistory}
                    pf={pf}
                    pfAll={pfAll}
                    today={today}
                    setShopStore={setShopStore}
                    toggleHave={toggleHave}
                    onChoose={(ai) => onChoose(di, mi, ai)}
                    onPick={(rid, sid) => onPick(di, mi, rid, sid)}
                    onMore={() => onMore(di, mi)}
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

interface MealProps {
  plan: Plan;
  dayIdx: number;
  date: string;
  meal: PlanMeal;
  history: HistoryEntry[];
  setHistory: (fn: (h: HistoryEntry[]) => HistoryEntry[]) => void;
  pf: PriceFns;
  pfAll: PriceFns;
  today: string;
  setShopStore: (store: string) => void;
  toggleHave: (id: string) => void;
  onChoose: (altIdx: number) => void;
  onPick: (recipeId: string, sideId?: string) => void;
  onMore: () => void;
}

function MealCard({ plan, dayIdx, date, meal, history, setHistory, pf, pfAll, today, setShopStore, toggleHave, onChoose, onPick, onMore }: MealProps) {
  const recipe = RECIPE_MAP[meal.recipeId];
  const key = `${plan.id}:${dayIdx}:${meal.slot}`;
  // u jednoho chodu může být zapsáno víc jídel (např. oběd od čtvrtka do soboty a jiný od pondělí)
  const isMine = (h: { source?: string }) => h.source === key || !!h.source?.startsWith(`${key}#`);
  const srcKey = `${key}#${meal.recipeId}`;
  const isCurrent = (h: { source?: string; recipeId?: string }) => isMine(h) && h.recipeId === meal.recipeId;
  const eaten = history.some(isCurrent);
  const last = useMemo(() => buildLast(history, key), [history, key]);
  const days = mealMult(meal);
  const people = plan.settings.people ?? 2;
  const mult = days * (people / 2);
  const ings = mealIngredients(recipe, meal.sideId, mult);
  const cost = planMealCost(meal, pf, people);
  const where = meal.leftover ? null : whereToBuy(meal.recipeId, meal.sideId, mult, pf);
  const byStore = meal.leftover ? null : mealPricesByStore(meal.recipeId, meal.sideId, mult, pfAll);

  const tracked = ings
    .map(([id]) => INGREDIENT_MAP[id])
    .filter((i) => i.kind === 'side' || i.kind === 'protein')
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'side' ? -1 : 1));

  const veg = ings.map(([id]) => INGREDIENT_MAP[id]).filter((i) => i.kind === 'veg' && !STAPLE_IDS.has(i.id));

  const eatenEntries = history.filter(isCurrent);
  const eatenDates = eatenEntries.map((h) => h.date).sort();
  const defaultFrom = date > today ? today : date;
  const defaultSel = (): string[] => {
    const out: string[] = [];
    for (let k = 0; k < Math.min(14, Math.max(1, days)); k++) {
      const d = addDays(defaultFrom, k);
      if (d <= today) out.push(d);
    }
    return out.length ? out : [today];
  };
  const [picking, setPicking] = useState(false);
  const [sel, setSel] = useState<string[]>([]);

  function openPicker() {
    setSel(eatenDates.length ? [...new Set(eatenDates)] : defaultSel());
    setPicking(true);
  }
  const toggleSel = (d: string) => setSel((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()));
  function saveEaten() {
    if (sel.length === 0) return;
    const ids = ings.map(([id]) => id);
    setHistory((h) => [
      ...h.filter((e) => !isCurrent(e)),
      ...sel.map((d) => ({ id: uid(), date: d, recipeId: recipe.id, ingredientIds: ids, source: srcKey })),
    ]);
    setPicking(false);
  }
  function cancelEaten() {
    setHistory((h) => h.filter((e) => !isCurrent(e)));
    setPicking(false);
  }
  const otherEaten = (() => {
    const m = new Map<string, string[]>();
    for (const h of history) {
      if (!isMine(h) || isCurrent(h) || !h.recipeId) continue;
      m.set(h.recipeId, [...(m.get(h.recipeId) ?? []), h.date]);
    }
    return [...m.entries()].map(([rid, ds]) => ({ rid, name: RECIPE_MAP[rid]?.name ?? 'Jiné jídlo', dates: ds.sort() }));
  })();
  const removeOther = (rid: string) => setHistory((h) => h.filter((e) => !(isMine(e) && e.recipeId === rid)));
  const eatenLabel = [...new Set(eatenDates)].map((d) => formatShort(d)).join(', ');

  const [query, setQuery] = useState('');
  // po výběru jiného jídla zůstane stránka u tohoto chodu (dřív po výměně skočila jinam, třeba k večeři)
  const articleRef = useRef<HTMLElement>(null);
  const scrollAfterChange = useRef(false);
  useEffect(() => {
    if (!scrollAfterChange.current) return;
    scrollAfterChange.current = false;
    setQuery('');
    articleRef.current?.scrollIntoView({ block: 'start' });
  }, [meal.recipeId]);
  const chooseAndStay = (fn: () => void) => () => {
    scrollAfterChange.current = true;
    fn();
  };
  const found = useMemo(
    () => searchRecipes(query, meal.slot === 'breakfast' ? 'breakfast' : 'main', { noMeat: plan.settings.noMeat, exclude: new Set([meal.recipeId]) }),
    [query, meal.slot, meal.recipeId, plan.settings.noMeat],
  );
  /** Z příloh receptu vybere tu, kterou jsi jedl nejdéle. */
  const bestSide = (r: Recipe): string | undefined => {
    if (!r.sides.length) return undefined;
    const dist = (id: string) => (last.ing[id] ? daysBetween(last.ing[id], today) : Infinity);
    return [...r.sides].sort((x, y) => dist(y) - dist(x))[0];
  };

  const altRow = (recipeId: string, sideId: string | undefined, onPickRow: () => void) => {
    const r = RECIPE_MAP[recipeId];
    const altMeal: PlanMeal = { slot: meal.slot, recipeId, sideId, doubled: meal.doubled, batchDays: meal.batchDays };
    const w = whereToBuy(recipeId, sideId, mult, pf);
    const ap = mealPricesByStore(recipeId, sideId, mult, pfAll);
    return (
      <li key={recipeId}>
        {r.photo && (
          <img
            className="alt-photo"
            src={r.photo.url}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
        <div className="alt-info">
          <b>
            <span className="ico" aria-hidden="true">
              {dishIcon(r, sideId)}
            </span>{' '}
            {r.name} <span className="diff">({difficulty(r)})</span>
          </b>
          <small>
            ⏱ {r.min}
            {r.extra ? ` + ${r.extra}` : ''} min · {fmtKc(planMealCost(altMeal, pf, people))}
            {sideId ? ` · příloha ${INGREDIENT_MAP[sideId].name}` : ''}
            {ap.stores.length > 0
              ? ` · nejlevněji ${inStore(ap.stores[0].store)} za ${fmtKc(ap.stores[0].total)}`
              : w.groups.length > 0
                ? ` · nakoupit: ${w.groups.slice(0, 3).map((g) => g.store).join(', ')}`
                : ''}
          </small>
        </div>
        <button onClick={onPickRow} aria-label={`Vybrat ${r.name}`}>
          Vybrat
        </button>
      </li>
    );
  };
  const seenTracked = tracked.filter((i) => last.ing[i.id]);
  const seenVeg = veg.filter((i) => last.ing[i.id]);
  const ingDetails = (
    <details className="ing-details">
      <summary>Suroviny pro {lidiLabel(people)}</summary>
      <ul className="ings">
        {ings.map(([id, a]) => {
          const i = INGREDIENT_MAP[id];
          const best = pf.best(id);
          return (
            <li key={id}>
              <span>
                <span className="ico" aria-hidden="true">
                  {iconOf(id)}
                </span>{' '}
                {i.name} <em>{fmtAmount(i.unit, a)}</em>
                {!meal.leftover && !pf.has(id) && packInfo(id, a, pf.eff(id)) && (
                  <em className="pack">
                    {' '}
                    (balení {packInfo(id, a, pf.eff(id))!.label} asi {fmtKc(packInfo(id, a, pf.eff(id))!.cost)})
                  </em>
                )}
                {!meal.leftover && (
                  <em className="ing-cost">
                    {' · '}
                    {pf.has(id) ? 'doma' : fmtKcFine(amountCost(id, a, pf.eff(id)))}
                  </em>
                )}
              </span>
              {!meal.leftover && (
                <button
                  className={`have-btn ${pf.has(id) ? 'on' : ''}`}
                  aria-pressed={pf.has(id)}
                  onClick={() => toggleHave(id)}
                >
                  {pf.has(id) ? '✓ Mám doma' : 'Mám doma'}
                </button>
              )}
              {best && !meal.leftover && (
                <span className="tag">
                  <StoreBadge store={best.store} /> {fmtPrice(best.shelfPrice)}/{UNIT_LABEL[i.unit]}
                  {best.hint ? ` ${best.hint} – přepočteno` : ''}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );



  return (
    <article ref={articleRef} className={`meal ${eaten ? 'eaten' : ''}`}>
      <div className="meal-top">
      <div className="meal-head">
        <span className="slot">
          <span aria-hidden="true">{SLOT_ICON[meal.slot]}</span> {SLOT_LABEL[meal.slot]}
        </span>
        <span className="cost">{meal.leftover ? (meal.slot === 'breakfast' ? 'stejná' : 'zbytky') : fmtKc(cost)}</span>
      </div>
      <h4 className="meal-title">
        {recipe.name}
        <span className="diff"> ({difficulty(recipe)})</span>
      </h4>
      {recipe.photo && (
        <figure className="photo">
          <img
            src={recipe.photo.url}
            alt={`${recipe.name}: hotové jídlo`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              const fig = e.currentTarget.parentElement;
              if (fig) fig.style.display = 'none';
            }}
          />
          <figcaption>
            {recipe.photo.similar ? 'Podobné jídlo, foto: ' : 'Foto: '}
            <a href={recipe.photo.link} target="_blank" rel="noreferrer">
              {recipe.photo.site}
            </a>
          </figcaption>
        </figure>
      )}
      <div className="recipe-link">
        {recipe.source ? (
          <a className="recipe-btn" href={recipe.source.url} target="_blank" rel="noreferrer">
            📖 Otevřít recept na {recipe.source.site} ↗
          </a>
        ) : recipe.similarLink ? (
          <a className="recipe-btn" href={recipe.similarLink.url} target="_blank" rel="noreferrer">
            📖 Podobný recept na {recipe.similarLink.site} ↗
          </a>
        ) : null}
      </div>
      <p className={meal.leftover ? 'meta leftover' : 'meta'}>
        {meal.leftover
          ? meal.slot === 'breakfast'
            ? 'Stejná snídaně jako dřív, suroviny už máš nakoupené.'
            : 'Stejné jídlo jako dřív, jíš zbytky, nevaří se.'
          : `⏱ ${recipe.min} min${recipe.extra ? ` + ${recipe.extra} min samo` : ''}${days > 1 ? ` · uvaříš najednou na ${days} ${dnyLabel(days)}` : ''}`}
      </p>

      {seenTracked.length > 0 && (
        <ul className="rotation">
          {seenTracked.map((i) => {
            const d = last.ing[i.id];
            const label = agoLabel(Math.max(0, daysBetween(d, today)));
            return (
              <li key={i.id} className={i.kind === 'side' ? 'side' : ''}>
                <b>{i.kind === 'side' ? 'Příloha: ' : ''}{i.name}</b>{' '}
                <span className="ico" aria-hidden="true">
                  {iconOf(i.id)}
                </span>{' '}
                – {label}
              </li>
            );
          })}
        </ul>
      )}

      {seenVeg.length > 0 && (
        <p className="veg-line">
          <b>Zelenina a ovoce:</b>{' '}
          {seenVeg.map((i, k) => {
            const d = last.ing[i.id];
            return (
              <span key={i.id}>
                {k > 0 ? ' · ' : ''}
                {i.name}{' '}
                <span className="ico" aria-hidden="true">
                  {iconOf(i.id)}
                </span>{' '}
                {agoLabel(Math.max(0, daysBetween(d, today)))}
              </span>
            );
          })}
        </p>
      )}
      <div className="actions eaten-row">
        {picking ? (
          <div className="eaten-pick">
            <b>Kdy jsi to jedl? <span className="muted">(můžeš víc dní)</span></b>
            <div className="eaten-chips">
              {[...new Set([...Array.from({ length: 5 }, (_, k) => addDays(today, -k)), ...sel])]
                .sort()
                .reverse()
                .map((d) => {
                  const n = daysBetween(d, today);
                  const lab = n === 0 ? 'Dnes' : n === 1 ? 'Včera' : n > 1 && n <= 4 ? `Před ${n} dny` : formatShort(d);
                  const on = sel.includes(d);
                  return (
                    <button key={d} className={`day-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggleSel(d)}>
                      {on ? '✓ ' : ''}
                      {lab}
                    </button>
                  );
                })}
            </div>
            <label className="eaten-other">
              Jiné datum
              <input
                type="date"
                value=""
                max={today}
                onChange={(e) => e.target.value && setSel((x) => (x.includes(e.target.value) ? x : [...x, e.target.value].sort()))}
              />
            </label>
            <div className="eaten-btns">
              <button className="primary" onClick={saveEaten} disabled={sel.length === 0}>
                Uložit
              </button>
              <button onClick={() => setPicking(false)}>Zavřít</button>
            </div>
          </div>
        ) : eaten ? (
          <>
            <span className="eaten-done">✓ Snědeno {eatenLabel}</span>
            <button onClick={openPicker}>Změnit</button>
            <button onClick={cancelEaten}>Zrušit</button>
          </>
        ) : (
          <button onClick={openPicker} aria-pressed={false}>
            Snědeno
          </button>
        )}
      </div>
      {otherEaten.length > 0 && (
          <ul className="eaten-others">
            {otherEaten.map((o) => (
              <li key={o.rid}>
                <span>
                  Zapsáno také: <b>{o.name}</b> ({[...new Set(o.dates)].map((d) => formatShort(d)).join(', ')})
                </span>
                <button className="mini" onClick={() => removeOther(o.rid)} aria-label={`Smazat záznam ${o.name}`}>
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {byStore && byStore.stores.length > 0 && (
        <div className="by-store">
          <b>Cena jídla, když nakoupíš jen v jednom obchodě:</b>
          <p className="hint">Klepni na obchod a uvidíš cenu rozepsanou po surovinách.</p>
          <ul>
            {byStore.stores.map((s, i) => (
              <li key={s.store} className={`${i === 0 ? 'best' : ''} ${pf.store === s.store ? 'chosen' : ''}`}>
                <details>
                  <summary>
                    <span>
                      <StoreBadge store={s.store} />
                      <small className="muted">
                        {' '}
                        · {s.onSale} {s.onSale === 1 ? 'surovina' : s.onSale < 5 ? 'suroviny' : 'surovin'} v akci
                        {i === 0 ? ', nejlevněji' : ''}
                      </small>
                    </span>
                    <b>{fmtKc(s.total)}</b>
                  </summary>
                  <PriceLines lines={s.lines} onToggleHave={toggleHave} />
                  <button className="mini" onClick={() => setShopStore(pf.store === s.store ? '' : s.store)}>
                    {pf.store === s.store ? 'Zrušit nákup jen v jednom obchodě' : `Nakupovat jen ${inStore(s.store)}`}
                  </button>
                </details>
              </li>
            ))}
            <li>
              <details>
                <summary>
                  <span>
                    Bez slev <small className="muted">· odhad</small>
                  </span>
                  <b>{fmtKc(byStore.base)}</b>
                </summary>
                <PriceLines lines={byStore.baseLines} onToggleHave={toggleHave} />
              </details>
            </li>
          </ul>
          {ingDetails}
        </div>
      )}
      {where && (
        <div className="where">
          <b>{pf.store ? `Nakoupit ${inStore(pf.store)}:` : 'Nakoupit nejlevněji:'}</b>
          {where.groups.length === 0 && where.other.length === 0 ? (
            <span> vše máš doma</span>
          ) : where.groups.length === 0 && !pf.store ? (
            <span> bez slevy v načtených letácích, kup kdekoliv</span>
          ) : (
            <ul>
              {where.groups.map((g) => (
                <li key={g.store}>
                  <StoreBadge store={g.store} />: {g.items.map((i) => `${iconOf(i.id)} ${i.name}${i.hint ? ` (${i.hint}!)` : ''}`).join(', ')}
                  <small>
                    {' '}
                    · zaplatíš asi {fmtKc(g.cost)}, ušetříš {fmtKc(g.saving)}
                  </small>
                </li>
              ))}
              {where.other.length > 0 && (
                <li>
                  <b>{pf.store ? `${pf.store} (bez akce)` : 'Kdekoliv'}</b>: {where.other.map((i) => `${iconOf(i.id)} ${i.name}`).join(', ')}
                  <small> · asi {fmtKc(where.otherCost)}</small>
                </li>
              )}
            </ul>
          )}
          {where.have.length > 0 && (
            <p className="have-line">
              <b>Mám doma:</b> {where.have.map((i) => `${iconOf(i.id)} ${i.name}`).join(', ')}
            </p>
          )}
        </div>
      )}
      {meal.leftover && <p className="where">Suroviny jsou nakoupené u prvního dne, kdy se jídlo vaří.</p>}

      {!(byStore && byStore.stores.length > 0) && ingDetails}

      {!meal.leftover && (
        <div className="alts alts-main">
          <div className="alts-head">
            <h5>Nebo si vyber jiné jídlo</h5>
            <button onClick={onMore}>Najít další recepty</button>
          </div>
          {meal.alts && meal.alts.length > 0 && (
            <ul>{meal.alts.map((a, ai) => altRow(a.recipeId, a.sideId, chooseAndStay(() => onChoose(ai))))}</ul>
          )}
        </div>
      )}

      {!meal.leftover && (
        <div className="alts recipe-search">
          <h5>Hledat konkrétní jídlo</h5>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="např. kuře, salát, sýr, těstoviny, brokolice"
            aria-label="Hledat jídlo podle názvu nebo suroviny"
          />
          {query.trim().length >= 2 &&
            (found.length === 0 ? (
              <p className="muted">Nic jsem nenašel. Zkus jiné slovo nebo kratší část slova.</p>
            ) : (
              <ul>{found.map((r) => altRow(r.id, bestSide(r), chooseAndStay(() => onPick(r.id, bestSide(r)))))}</ul>
            ))}
        </div>
      )}
    </article>
  );
}

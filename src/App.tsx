import { useMemo, useState } from 'react';
import { FlyersTab } from './components/FlyersTab';
import { HistoryTab } from './components/HistoryTab';
import { PlanTab } from './components/PlanTab';
import { ShoppingTab } from './components/ShoppingTab';
import { leafletDiscounts } from './data/leaflets';
import type { DurationFilter } from './data/recipes';
import { lidiLabel, todayISO } from './lib/format';
import { migrateDiscounts, migrateHistory, migrateIds } from './lib/migrate';
import { PROFILE, PROFILES } from './lib/profile';
import { chooseAlternative, chooseRecipe, generatePlan, makePriceFns, moreAlternatives } from './lib/planner';
import type { Discount, HistoryEntry, Plan, PriceOverrides, Settings } from './lib/types';
import { useStored } from './lib/useStored';

type Tab = 'plan' | 'shop' | 'history' | 'flyers';

const NO_PRICES: PriceOverrides = {};

const TABS: { id: Tab; label: string }[] = [
  { id: 'plan', label: 'Jídelníček' },
  { id: 'shop', label: 'Nákup' },
  { id: 'history', label: 'Co jsem jedl' },
  { id: 'flyers', label: 'Letáky' },
];

/** Z „do 35 min“, „do hodiny“ a „do 1,5 h“ zůstane jen nejdelší (výsledek je stejný, protože každá zahrnuje kratší). */
function limitOnly(d: DurationFilter): DurationFilter {
  const widest = d.mid ? 'mid' : d.short ? 'short' : d.fast ? 'fast' : null;
  return { ...d, fast: widest === 'fast', short: widest === 'short', mid: widest === 'mid' };
}

/** Starší nastavení mělo „rychlý režim“ a jen dvě délky. Převede se na tři volby. */
function migrateDuration(s: Partial<Settings> & { quick?: boolean }): DurationFilter {
  const d = (s.duration ?? {}) as Partial<DurationFilter>;
  if (typeof d.fast === 'boolean') {
    // volba „nad hodinu“ zanikla: nahradila ji „do 1,5 hodiny“ a „nad hodinu a půl“
    return limitOnly({ fast: d.fast, short: !!d.short, long: false, mid: !!d.mid || !!d.long, xlong: !!d.xlong || !!d.long });
  }
  if (s.quick) return { fast: true, short: false, long: false };
  return limitOnly({ fast: true, short: d.short !== false, long: false, mid: d.long !== false, xlong: d.long !== false });
}

export default function App() {
  const today = todayISO();
  const [tab, setTab] = useState<Tab>('plan');
  const [settings, setSettings] = useStored<Settings>('jid.settings', {
    people: 2,
    days: 3,
    budget: 400,
    useBudget: true,
    useDate: true,
    slots: { breakfast: true, lunch: true, dinner: true },
    noMeat: false,
    duration: { fast: true, short: false, long: false, mid: false, xlong: false },
    batch: false,
    repeat: { breakfast: 1, lunch: 1, dinner: 1 },
    startDate: today,
  });
  const [history, setHistory] = useStored<HistoryEntry[]>('jid.history', [], migrateHistory);
  const [discounts, setDiscounts] = useStored<Discount[]>('jid.discounts', [], migrateDiscounts);
  // ruční ceny se už nenastavují (záložka Ceny zrušena), běžné ceny jsou v aplikaci
  const prices: PriceOverrides = NO_PRICES;
  const [plan, setPlan] = useStored<Plan | null>('jid.plan', null);
  const [checked, setChecked] = useStored<Record<string, boolean>>('jid.checked', {});
  // kde nakupuji (prázdné = nejlevněji ve víc obchodech) a co mám doma
  const [shopStore, setShopStore] = useStored<string>('jid.shopStore', '');
  const [have, setHave] = useStored<string[]>('jid.have', [], migrateIds);
  // jídla z posledních návrhů, aby se při dalším návrhu nenabízelo pořád totéž
  const [recent, setRecent] = useStored<string[]>('jid.recent', []);

  // slevy z letáků (součást aplikace) + ty, které si zadáš ručně
  const allDiscounts = useMemo(() => [...leafletDiscounts(), ...discounts], [discounts]);
  // starý uložený začátek v minulosti neposouvá plán do minulosti
  const effectiveSettings: Settings = {
    ...settings,
    duration: migrateDuration(settings),
    noMeat: !!settings.noMeat,
    people: Math.min(8, Math.max(1, Math.round(settings.people ?? 2))),
    sources: undefined,
    repeat: { breakfast: settings.repeat?.breakfast ?? 1, lunch: settings.repeat?.lunch ?? 1, dinner: settings.repeat?.dinner ?? 1 },
    useBudget: settings.useBudget !== false,
    useDate: settings.useDate !== false,
    startDate: settings.useDate === false || settings.startDate < today ? today : settings.startDate,
  };

  // slevy se berou k prvnímu dni plánu (plán na pondělí použije pondělní leták)
  // zobrazený plán se hned přepočítá podle zvoleného počtu lidí a rozpočtu (bez nového návrhu)
  const viewPlan = useMemo(
    () => (plan ? { ...plan, settings: { ...plan.settings, people: effectiveSettings.people, budget: effectiveSettings.budget } } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, effectiveSettings.people, effectiveSettings.budget],
  );
  const refDate = plan ? (plan.settings.startDate < today ? today : plan.settings.startDate) : effectiveSettings.startDate;
  // pfAll = všechny obchody (pro porovnání), pf = podle zvoleného způsobu nákupu
  const pfAll = useMemo(() => makePriceFns(prices, allDiscounts, refDate, { have }), [prices, allDiscounts, refDate, have]);
  const pf = useMemo(
    () => (shopStore ? makePriceFns(prices, allDiscounts, refDate, { store: shopStore, have }) : pfAll),
    [prices, allDiscounts, refDate, have, shopStore, pfAll],
  );
  const toggleHave = (id: string) => setHave((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]));


  function onGenerate() {
    const seed = Math.floor(Math.random() * 1e9);
    const next = generatePlan({
      settings: effectiveSettings,
      history,
      discounts: allDiscounts,
      prices,
      today: effectiveSettings.startDate,
      seed,
      store: shopStore || undefined,
      have,
      recent,
    });
    setPlan(next);
    const shown = next.days.flatMap((d) => d.meals.flatMap((m) => [m.recipeId, ...(m.alts ?? []).map((a) => a.recipeId)]));
    setRecent([...new Set([...shown, ...recent])].slice(0, 90));
    setChecked({});
  }

  function onChoose(dayIdx: number, mealIdx: number, altIdx: number) {
    if (!plan) return;
    setPlan(chooseAlternative(plan, dayIdx, mealIdx, altIdx));
  }

  function onPick(dayIdx: number, mealIdx: number, recipeId: string, sideId?: string) {
    if (!plan) return;
    setPlan(chooseRecipe(plan, dayIdx, mealIdx, recipeId, sideId));
  }

  function onMore(dayIdx: number, mealIdx: number) {
    if (!plan) return;
    const seed = Math.floor(Math.random() * 1e9);
    setPlan(moreAlternatives(plan, dayIdx, mealIdx, { history, discounts: allDiscounts, prices, today: refDate, store: shopStore || undefined, have }, seed));
  }

  return (
    <div className="app">
      <header>
        <h1>Jídelníček{PROFILE ? ` · ${PROFILES.find((x) => x.id === PROFILE)?.label}` : ''}</h1>
        <p>pro {lidiLabel(effectiveSettings.people ?? 2)}, podle rozpočtu, času a letáků</p>
        <p className="profiles">
          {PROFILES.map((x) => (
            <a key={x.id} href={`/${x.id}`} className={PROFILE === x.id ? 'on' : ''}>
              {x.label}
            </a>
          ))}
          <button className="refresh" onClick={() => window.location.reload()} aria-label="Načíst novou verzi aplikace" title="Načíst novou verzi">
            ↻
          </button>
        </p>
      </header>

      <nav aria-label="Sekce">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} aria-current={tab === t.id} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'plan' && (
          <PlanTab
            settings={effectiveSettings}
            setSettings={setSettings}
            plan={viewPlan}
            history={history}
            setHistory={setHistory}
            pf={pf}
            pfAll={pfAll}
            today={today}
            shopStore={shopStore}
            setShopStore={setShopStore}
            storesWithDeals={pfAll.stores}
            toggleHave={toggleHave}
            have={have}
            clearHave={() => setHave([])}
            onGenerate={onGenerate}
            onChoose={onChoose}
            onPick={onPick}
            onMore={onMore}
            goTo={setTab}
          />
        )}
        {tab === 'shop' && (
          <ShoppingTab
            plan={viewPlan}
            pf={pf}
            pfAll={pfAll}
            checked={checked}
            setChecked={setChecked}
            shopStore={shopStore}
            setShopStore={setShopStore}
            toggleHave={toggleHave}
            clearHave={() => setHave([])}
            goTo={setTab}
          />
        )}
        {tab === 'history' && <HistoryTab history={history} setHistory={setHistory} today={today} />}
        {tab === 'flyers' && <FlyersTab discounts={discounts} setDiscounts={setDiscounts} prices={prices} today={today} />}
      </main>

      <footer>
        Data se ukládají jen v tomhle prohlížeči. Ceny jsou orientační odhad.
        <br />
        Verze z {new Date(__BUILD_TIME__).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}
        {' · '}
        <button className="link" onClick={() => window.location.reload()}>
          Načíst novou verzi
        </button>
      </footer>
    </div>
  );
}

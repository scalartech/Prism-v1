/**
 * Breakpoint Analysis — the equity values at which each security starts to
 * participate. Calculated from the company's cap table by default
 * (`breakpointsFor`); switching on custom breakpoints turns the per-security
 * amounts into inputs and lets the analyst add breakpoints.
 *
 * States: calculated (default) · custom-3 · custom-4 (one breakpoint added).
 */
import { useCallback, useState } from 'react';
import {
  Banner, ContextMenu, DataGrid, Icon, MenuItem, SplitButton, ColumnHeader, GridValueCell, Row, RowLabelCell, Switch, icons,
  type RowLabelType, type ValueKind,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { companyById } from '../../data/fixtures.js';
import { CapTableLayout } from './CapTableLayout.js';
import { breakpointsFor } from './data.js';
import { useValuationContext, valuation } from '../../domain/context.js';
import { useEditor } from '../../domain/useEditor.js';
import { descendingAt, parseNumber } from '../../domain/index.js';
import { ABSENCE_LABEL } from '../../domain/index.js';
import { EditCell } from '../../shell/EditCell.js';

const LETTERS = 'ABCDEFGHIJ';
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

interface Table { range: string[]; price: string[]; bySecurity: string[][]; total: string[] }

/**
 * Custom breakpoints are symbolic ($A, $B…) until the analyst enters the equity
 * value where each one ends; the last always runs to Infinity.
 */
function custom(bounds: ReadonlyArray<number | undefined>, securities: number): Table {
  const n = bounds.length + 1;
  const last = (i: number) => i === n - 1;
  const at = (i: number) => (i < 0 ? '$0' /* lint-allow: real-zero (the first range starts at zero) */ : bounds[i] !== undefined ? usd0.format(bounds[i]!) : `$${LETTERS[i]}`);
  // Amounts are not calculated for a custom schedule in the prototype (P5, P6).
  const amounts = Array.from({ length: n }, () => ABSENCE_LABEL['not-calculated']);
  return {
    range: Array.from({ length: n }, (_, i) => `${at(i - 1)} to ${last(i) ? 'Infinity' : at(i)}`),
    price: Array.from({ length: n }, (_, i) => (last(i) ? 'Infinity' : ABSENCE_LABEL['not-calculated'])),
    bySecurity: Array.from({ length: securities }, () => amounts),
    total: amounts,
  };
}

const countFor = (state: string) => (state === 'custom-4' ? 4 : 3);

export function Breakpoints({ state, params }: ScreenProps) {
  const company = companyById(params.companyId);
  const ctx = useValuationContext(company);
  const { capTable } = ctx;
  // The mode is part of the valuation context, so Waterfall can say which set it uses (UX-01).
  const useCustom = state === 'calculated' ? ctx.ctx.breakpointMode === 'custom' : true;
  const setUseCustom = (on: boolean) => valuation.setContext(company, { breakpointMode: on ? 'custom' : 'calculated' });

  // P7: custom breakpoints ascend (DOC). Reported on Save, never reordered.
  const validate = useCallback((bounds: Array<number | undefined>) =>
    descendingAt(bounds).map((i) => ({ label: `Breakpoint ${i + 1} must end above Breakpoint ${i}.` })), []);
  const ed = useEditor<Array<number | undefined>>(() => Array.from({ length: countFor(state) - 1 }, () => undefined), { validate, readOnly: ctx.readOnly });
  const bad = new Set(ed.showErrors ? descendingAt(ed.data) : []);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  // The column whose end the analyst just added carries a focus ring until its end value is entered.
  const [fresh, setFresh] = useState<readonly number[]>([]);
  const addBreakpoint = () => {
    setAddMenuOpen(false);
    if (ed.data.length + 1 >= LETTERS.length) return;
    setFresh((f) => [...f, ed.data.length]);
    ed.update((cur) => [...cur, undefined]);
  };

  const calc = breakpointsFor(company, capTable.scenario);
  const data: Table = useCustom
    ? custom(ed.data, calc.securities.length)
    : {
      range: calc.points.map((p) => p.range),
      price: calc.points.map((p) => p.price),
      bySecurity: calc.securities.map((_, si) => calc.points.map((p) => p.bySecurity[si]!)),
      total: calc.points.map((p) => p.total),
    };
  const input: ValueKind = useCustom ? 'editable' : 'calculated';

  let stripe = 0;
  const row = (label: string, labelType: RowLabelType, kind: ValueKind, values: string[]) => {
    stripe += 1;
    return (
      <Row key={label} zebra={labelType === 'line-item' && stripe % 2 === 0} type={labelType === 'total' ? 'total' : undefined} aria-label={label}>
        <RowLabelCell type={labelType}>{label}</RowLabelCell>
        {values.map((val, i) => <GridValueCell key={i} kind={kind}>{val}</GridValueCell>)}
      </Row>
    );
  };

  return (
    <CapTableLayout
      company={company}
      page="breakpoints"
      save={useCustom}
      onSave={ed.save}
      saveState={ed.saveState}
      overlay={ed.guard.dialog}
      action={(
        <>
        {/* The mode switch lives in the Tertiary Menu, after the table tools (Figma: Breakpoint Analysis). */}
        <Switch size="s" checked={useCustom} onChange={(e) => setUseCustom(e.currentTarget.checked)}>
          Use Custom Breakpoints
        </Switch>
        {useCustom && (
        // Only custom breakpoints can be added to; sits between the switch and Save, so the menu opens downward.
        <SplitButton
          variant="secondary"
          size="xs"
          leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
          menuLabel="More ways to add a breakpoint"
          onClick={addBreakpoint}
          menuOpen={addMenuOpen}
          onMenuToggle={() => setAddMenuOpen((o) => !o)}
          menu={addMenuOpen && (
            <ContextMenu label="Add breakpoint">
              <MenuItem onClick={addBreakpoint}>Add breakpoint column</MenuItem>
            </ContextMenu>
          )}
        >
          Add Breakpoint
        </SplitButton>
        )}
        </>
      )}
    >
      {ed.showErrors && <Banner tone="negative" title="To save, enter breakpoints in ascending order." issues={ed.issues} />}

      <DataGrid entry
        label={useCustom ? 'Custom breakpoints' : 'Calculated breakpoints'}
        style={{ width: `${Math.min(100, 22 + 13 * data.range.length)}%` }}
        head={
          <>
            <ColumnHeader tone="subtle" grow={2}>{useCustom ? 'Custom Breakpoints' : 'Calculated Breakpoints'}</ColumnHeader>
            {data.range.map((_, i) => <ColumnHeader tone="subtle" key={i} numeric pending={useCustom && fresh.includes(i) && ed.data[i] === undefined}>{`Breakpoint ${i + 1}`}</ColumnHeader>)}
          </>
        }
      >
        {row('Breakpoint Range', 'line-item', 'calculated', data.range)}
        {useCustom && (
          <Row aria-label="Ends at equity value">
            <RowLabelCell>Ends at Equity Value</RowLabelCell>
            {ed.data.map((b, i) => (
              <EditCell
                key={i}
                label={`Breakpoint ${i + 1} ends at`}
                value={b === undefined ? '' : usd0.format(b)}
                onCommit={(t) => ed.update((cur) => cur.map((x, j) => (j === i ? parseNumber(t) : x)))}
                error={bad.has(i) ? `Must be above Breakpoint ${i}` : null}
                missing={fresh.includes(i) && b === undefined}
                readOnly={ctx.readOnly}
              />
            ))}
            <GridValueCell state="not-applicable">Infinity</GridValueCell>
          </Row>
        )}
        {row('Breakpoint Price per Common Share', 'subtotal', 'total', data.price)}
        {calc.securities.map((s, si) => row(s, 'line-item', input, data.bySecurity[si]!))}
        {row('Total', 'total', 'total', data.total)}
      </DataGrid>
    </CapTableLayout>
  );
}

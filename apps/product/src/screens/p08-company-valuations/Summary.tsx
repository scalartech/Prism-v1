/**
 * Valuations — Summary. How each approach (GPC, M&A comps…) rolls into the
 * enterprise and equity value, how the equity is allocated across scenarios
 * (Waterfall, OPM) and the resulting value per share of every security.
 *
 * States: default (a new version with no approaches or scenarios yet — two
 * empty states) · populated (the full summary; the Figma frame is 1247 tall).
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  Button, Card, ContextMenu, DataGrid, MenuItem, SplitButton, EmptyState, GridColumnDivider, ColumnHeader,
  GridValueCell, Icon, Row, RowLabelCell, icons, space, type RowLabelType, type ValueKind,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { companyById } from '../../data/fixtures.js';
import { ValuationsLayout } from './ValuationsLayout.js';
import { allocationRowsFor, approachRowsFor } from './data.js';
import { approachRowsFromBackend, withBackendScenarios } from './backendData.js';
import { BackendWeighting } from './BackendWeighting.js';
import { ConnectionBanner } from '../../shell/ConnectionBanner.js';
import { useBackendValuation } from '../../data/useBackendValuation.js';
import { useValuationContext } from '../../domain/context.js';
import { WeightingPanel } from './WeightingPanel.js';
import { useMoney } from '../../shell/displayUnit.js';

function Empty({ title, body, action, onAction }: { title: string; body: string; action: string; onAction: () => void }) {
  return (
    <div style={{ alignSelf: 'center', width: '32%', minWidth: 0 }}>
      <Card>
        <EmptyState
          type="no-data"
          icon={<Icon size="xl" tone="brand"><icons.Error /></Icon>}
          title={title}
          body={body}
          actions={<Button variant="secondary" onClick={onAction}>{action}</Button>}
        />
      </Card>
    </div>
  );
}

const cell = (kind: ValueKind, v: string | undefined, key: string) => <GridValueCell key={key} kind={kind}>{v}</GridValueCell>;

export function Summary({ state, params }: ScreenProps) {
  const company = companyById(params.companyId);
  const v = useValuationContext(company);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  // Money follows the Currency Selector; per-share rows convert only.
  const money = useMoney();
  const m = (label: string, t: string | undefined) => (t === undefined ? t : /per share/i.test(label) ? money.price(t) : money.amount(t));
  useEffect(() => setMenuOpen(false), [state]);
  const openMenu = () => setMenuOpen(true);
  // The backend's valuation, when it has one for this company (Cohesity in M1). Otherwise the frame data below.
  const bv = useBackendValuation(company.id);
  const fromBackend = bv.dto !== undefined;
  const populated = state === 'populated' || fromBackend;

  const V = 'minmax(max-content, 1fr)';
  const row = (key: string, label: string, type: RowLabelType, cells: ReactNode[], dividerAt: number, zebra: boolean) => (
    <Row key={key} aria-label={label} zebra={zebra && type !== 'total'} type={type === 'total' ? 'total' : undefined}>
      <RowLabelCell type={type}>{label}</RowLabelCell>
      {cells.slice(0, dividerAt)}
      <GridColumnDivider type="pinned" />
      {cells.slice(dividerAt)}
    </Row>
  );

  return (
    <ValuationsLayout
      company={company}
      tab="summary"
      approachMenuOpen={menuOpen}
      onApproachMenuChange={setMenuOpen}
      toolbarAdd={(
        <SplitButton
          variant="secondary"
          size="xs"
          leadingIcon={<Icon size="s" tone="inherit"><icons.Add /></Icon>}
          onClick={openMenu}
          menuOpen={addMenuOpen}
          menuLabel="More ways to add"
          onMenuToggle={() => setAddMenuOpen((o) => !o)}
          menu={addMenuOpen && (
            <ContextMenu label="Add to the valuation">
              <MenuItem onClick={() => { setAddMenuOpen(false); openMenu(); }}>Add approach</MenuItem>
            </ContextMenu>
          )}
        >
          Add Allocation Scenario
        </SplitButton>
      )}
    >
      {(fromBackend || bv.error?.kind === 'unavailable') && <ConnectionBanner hasData={fromBackend} />}
      {!populated && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: space['2xl'], paddingTop: space.xl }}>
          <Empty title="The Valuation has no approaches" body="Please add an approach to continue" action="Add approach" onAction={openMenu} />
          <Empty title="The Equity Allocation has no scenarios" body="Please add a scenario to continue" action="Add allocation scenario" onAction={openMenu} />
        </div>
      )}

      {populated && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: space.xl }}>
          <DataGrid entry
            label="Valuation summary"
            columns={['minmax(max-content, 2fr)', V, V, 'auto', V, V]}
            style={{ width: '70%' }}
            head={
              <>
                <ColumnHeader tone="subtle">Valuation Summary</ColumnHeader>
                <ColumnHeader tone="subtle" numeric mark label="Approaches">Enterprise Value</ColumnHeader>
                <ColumnHeader tone="subtle" numeric mark>Equity Value</ColumnHeader>
                <GridColumnDivider type="pinned" />
                <ColumnHeader tone="subtle" numeric mark="series-1" label="Allocation Scenarios">Waterfall</ColumnHeader>
                <ColumnHeader tone="subtle" numeric mark="series-1">OPM</ColumnHeader>
              </>
            }
          >
            {(bv.dto ? approachRowsFromBackend(bv.dto) : approachRowsFor(company, v.valuation)).map((r, i) => row(r.label, r.label, r.type,
              [cell(r.type === 'total' ? 'total' : 'calculated', m(r.label, r.ev), 'ev'), cell(r.type === 'total' ? 'total' : 'calculated', m(r.label, r.equity), 'eq'),
                cell(r.kind, m(r.label, r.waterfall), 'w'), cell(r.kind, m(r.label, r.opm), 'o')], 2, i % 2 === 1))}
          </DataGrid>

          <DataGrid entry
            label="Equity allocation"
            columns={['minmax(max-content, 2fr)', 'auto', V, V, V]}
            style={{ width: '60%' }}
            head={
              <>
                <ColumnHeader tone="subtle">Equity Allocation</ColumnHeader>
                <GridColumnDivider type="pinned" />
                <ColumnHeader tone="subtle" numeric mark="series-1" label="Allocation Scenarios">Waterfall</ColumnHeader>
                <ColumnHeader tone="subtle" numeric mark="series-1">OPM</ColumnHeader>
                <ColumnHeader tone="subtle" numeric mark="positive" label="Weighted">Weighted Value</ColumnHeader>
              </>
            }
          >
            {allocationRowsFor(company, bv.dto ? withBackendScenarios(v.valuation, bv.dto) : v.valuation, v.capTable.name).map((r, i) => row(`${i}-${r.label}`, r.label, r.type,
              [cell(r.kind, m(r.label, r.values[0]), 'w'),
                cell(r.kind, m(r.label, r.values[1]), 'o'),
                cell(r.type === 'total' ? 'total' : 'calculated', m(r.label, r.values[2]), 'x')], 0, i % 2 === 1))}
          </DataGrid>

          {fromBackend ? <BackendWeighting bv={bv} /> : <WeightingPanel company={company} />}
        </div>
      )}
    </ValuationsLayout>
  );
}

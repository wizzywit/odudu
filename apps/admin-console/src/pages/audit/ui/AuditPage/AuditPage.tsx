import { AreaGate } from '#/widgets/shell';
import {
  useAuditArea,
  useAuditPage,
  type AuditPageState,
} from '#/pages/audit/use-cases/useAuditPage';
import { AuditFilters } from '#/pages/audit/ui/AuditFilters';
import { AssistantTaskButton } from '#/features/assistant-actions';
import { auditColumns, AuditTable, CORRELATION_NOTE } from '#/entities/audit-event';
import { Button } from '#/shared/ui/Button';
import { EmptyState } from '#/shared/ui/EmptyState';
import { ListGate } from '#/shared/ui/ListGate';
import { LoadMoreFailed } from '#/shared/ui/LoadMore';
import { LiveMessage } from '#/shared/ui/Message';
import { Note } from '#/shared/ui/Note';
import { PageHeader } from '#/shared/ui/PageHeader';
import { Pager } from '#/shared/ui/Pager';
import { TableSkeleton } from '#/shared/ui/Skeleton';
import styles from '#/pages/audit/ui/AuditPage/AuditPage.module.css';

function Rows({ page }: { page: AuditPageState }) {
  const { list, hrefs, narrowed } = page;
  const { empty } = page.words;
  if (list.rows.length === 0 && narrowed) {
    return (
      <EmptyState
        variant="nothing-matches"
        title={empty.matchesTitle}
        action={<Button onPress={page.form.clear}>{empty.showEvery}</Button>}
      >
        {empty.matchesText}
      </EmptyState>
    );
  }
  if (list.rows.length === 0) {
    return (
      <EmptyState variant="nothing-yet" title={empty.yetTitle}>
        {empty.yetText}
      </EmptyState>
    );
  }
  return (
    <>
      <AuditTable label={page.words.trailLabel} rows={list.rows} withResource hrefs={hrefs} />
      <Pager label={page.words.trailLabel} list={list} />
      {list.loadMoreFailed ? <LoadMoreFailed noun={page.words.load.moreFailedNoun} /> : null}
    </>
  );
}

function Body({ page }: { page: AuditPageState }) {
  const { list } = page;
  if (list.staleCursor) {
    return (
      <EmptyState
        variant="failed"
        title={page.words.stale.title}
        action={<Button onPress={list.startAgain}>{page.words.stale.startAgain}</Button>}
      >
        {page.words.stale.text}
      </EmptyState>
    );
  }
  if (list.tooBroad) {
    return (
      <EmptyState
        variant="failed"
        title={page.words.tooBroad.title}
        action={
          <Button onPress={page.tooBroad.searchLastDay}>{page.words.tooBroad.searchLastDay}</Button>
        }
      >
        {page.tooBroad.advice}
      </EmptyState>
    );
  }
  return (
    <ListGate
      list={list}
      loading={
        <TableSkeleton
          label={page.words.load.loading}
          columns={auditColumns({ withResource: true })}
        />
      }
      refused={{ capability: 'view-audit', noun: page.title }}
      failed={page.words.load.failed}
      unchanged
    >
      {() => <Rows page={page} />}
    </ListGate>
  );
}

function Trail({ tenant }: { tenant: string }) {
  const page = useAuditPage(tenant);
  const refused = page.list.status === 'refused';
  return (
    <>
      <PageHeader
        title={page.title}
        kicker={tenant}
        description={page.words.header.description}
        {...(refused
          ? {}
          : {
              actions: (
                <>
                  <AssistantTaskButton tenant={tenant} task="explain-event" />
                  <Button isDisabled={page.exporting.busy} onPress={page.exporting.start}>
                    {page.exporting.busy
                      ? page.words.header.exportingLabel
                      : page.words.header.exportLabel}
                  </Button>
                </>
              ),
            })}
      />
      <div className={styles.page}>
        {refused ? null : <AuditFilters form={page.form} />}
        {page.list.ignored.map((text) => (
          <Note key={text}>{text}</Note>
        ))}
        <div className={styles.meta}>
          <p>
            {page.words.notes.noCount}
            {page.range === null ? null : ` ${page.range}`}
          </p>
          <p>{CORRELATION_NOTE}</p>
          <p>{page.words.notes.export}</p>
        </div>
        <LiveMessage label={page.words.notes.lastExport}>{page.exporting.message}</LiveMessage>
        <Body page={page} />
      </div>
    </>
  );
}

export function AuditPage({ tenant }: { tenant: string }) {
  const { area, title } = useAuditArea();
  return (
    <AreaGate tenant={tenant} area={area} title={title}>
      <Trail tenant={tenant} />
    </AreaGate>
  );
}

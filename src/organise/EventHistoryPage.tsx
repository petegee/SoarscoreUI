// The competition's event history: the engine's immutable log, read directly
// and grouped as the engine groups it
// (competition-event-history.md WI-3). This is the audit
// surface GET /competition cannot be: setup, draw decisions, task-round
// lifecycle, rulings and penalties live on the competition stream, and every
// entry has a stream of its own. Display only — the engine's summaries and
// payloads are shown as they arrive, never parsed or re-ordered. The log has
// no cross-stream timeline in its shape, so the streams stay as the engine groups
// them; each card shows the engine's recordedAt (append time) in local time.
//
// Every event is one card of the same shape: what happened, the engine's
// summary, and who did it by name (the log carries only a person id, so the
// names are read from /person).

import {
  Accordion,
  Avatar,
  Badge,
  Button,
  Card,
  Code,
  Group,
  NativeSelect,
  ScrollArea,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useParams } from "@tanstack/react-router";
import { useState } from "react";
import type { Schema } from "../api/client";
import { usePerson } from "../session/person";
import { isOrganiser } from "../shell/access";
import { AnchorLink } from "../shell/links";
import { LoadFailed, OrganisersOnly, PageLoader } from "../shell/notices";
import { usePageTitle } from "../shell/pageTitle";
import {
  actorKey,
  actorLabel,
  actorNote,
  actorPersonIds,
  eventMatches,
  eventTitle,
  formatRecordedAt,
  NO_PERSON,
  streamTitle,
} from "./eventHistory";
import { useCompetitionEventLog, usePersonNames } from "./queries";

type EventLogEvent = Schema<"EventLogEventView">;

export function EventHistoryPage() {
  const { competitionId } = useParams({
    from: "/competitions/$competitionId/organise/history",
  });
  const person = usePerson();
  usePageTitle("Event history");
  if (!isOrganiser(person)) return <OrganisersOnly />;
  return <EventHistory competitionId={competitionId} />;
}

function EventHistory({ competitionId }: { competitionId: string }) {
  const [text, setText] = useState("");
  const [personFilter, setPersonFilter] = useState("");
  const [includePayload, setIncludePayload] = useState(false);
  const log = useCompetitionEventLog(competitionId, includePayload);
  const { names, settled } = usePersonNames(
    actorPersonIds(log.data?.streams ?? []),
  );

  if (log.isError)
    return <LoadFailed error={log.error} onRetry={() => void log.refetch()} />;
  // Only the first load waits for names. A later read that brings a new actor
  // (Refresh, the payload switch) keeps the page and its filters in place,
  // and the name fills in when it lands.
  if (log.isPending || (!settled && names.size === 0))
    return <PageLoader label="Loading the event history…" />;

  const nameOf = (event: EventLogEvent) =>
    actorLabel(event.actor, names.get(actorKey(event.actor)));

  const needle = text.trim().toLowerCase();
  const filtering = needle !== "" || personFilter !== "";
  const streams = log.data.streams
    .map((stream) => ({
      stream,
      events: stream.events.filter((event) =>
        eventMatches(stream, event, {
          text: needle,
          person: personFilter,
          actorName: nameOf(event),
        }),
      ),
    }))
    .filter(({ events }) => !filtering || events.length > 0);

  // The competition stream is open first; while filtering, every stream with
  // a match opens so the result is visible without another tap.
  const opened = filtering
    ? streams.map(({ stream }) => stream.streamId)
    : log.data.streams.slice(0, 1).map((stream) => stream.streamId);

  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <AnchorLink
          to="/competitions/$competitionId/organise"
          params={{ competitionId }}
          size="sm"
        >
          ← Setup
        </AnchorLink>
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
          <Stack gap={2} maw={560}>
            <Title order={2} size="h3">
              Event history
            </Title>
            <Text size="sm" c="dimmed">
              Everything recorded for this competition, grouped by stream: the
              competition itself, then each pilot's task-round. Times are when
              SoarScore recorded each event, in your time zone.
            </Text>
          </Stack>
          <Button
            variant="default"
            size="xs"
            onClick={() => void log.refetch()}
            loading={log.isFetching}
          >
            Refresh
          </Button>
        </Group>
      </Stack>

      <Stack gap="sm">
        <Group align="flex-end" gap="md" grow preventGrowOverflow={false}>
          <TextInput
            label="Search"
            placeholder="Event, pilot or task-round…"
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
            miw={220}
          />
          <NativeSelect
            label="Done by"
            value={personFilter}
            onChange={(event) => setPersonFilter(event.currentTarget.value)}
            data={personOptions(log.data.streams, names)}
            miw={220}
          />
        </Group>
        <Switch
          label="Show event payloads"
          checked={includePayload}
          onChange={(event) => setIncludePayload(event.currentTarget.checked)}
        />
      </Stack>

      {streams.length === 0 ? (
        <Text size="sm" c="dimmed" role="status">
          {filtering
            ? "No events match those filters."
            : "The engine has recorded no events for this competition."}
        </Text>
      ) : (
        // Keyed on the filters: a change remounts the accordion with the
        // matching streams open (defaultValue only applies on mount).
        <Accordion
          key={`${needle}|${personFilter}`}
          multiple
          defaultValue={opened}
          variant="separated"
        >
          {streams.map(({ stream, events }) => (
            <Accordion.Item key={stream.streamId} value={stream.streamId}>
              <Accordion.Control>
                <Group justify="space-between" wrap="nowrap" gap="sm">
                  <Text size="sm" fw={600}>
                    {streamTitle(stream)}
                  </Text>
                  <Badge variant="light" size="sm" style={{ flexShrink: 0 }}>
                    {events.length} {events.length === 1 ? "event" : "events"}
                  </Badge>
                </Group>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="xs">
                  {events.map((event) => (
                    <EventCard
                      key={event.version}
                      event={event}
                      who={names.get(actorKey(event.actor))}
                    />
                  ))}
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          ))}
        </Accordion>
      )}
    </Stack>
  );
}

/** "Everyone", then each named person with how much they did, then the unattributed. */
function personOptions(
  streams: Schema<"EventLogStreamView">[],
  names: Map<string, string>,
): { value: string; label: string }[] {
  const counts = new Map<string, number>();
  for (const stream of streams) {
    for (const event of stream.events) {
      const key = actorKey(event.actor);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  // People whose names can't be read are numbered, so two of them never
  // share a label; an id is never shown.
  let unknown = 0;
  const people = [...counts.entries()]
    .filter(([key]) => key !== NO_PERSON)
    .map(([key, count]) => {
      const name = names.get(key);
      return { key, count, name };
    })
    .sort((a, b) =>
      a.name === undefined
        ? b.name === undefined
          ? 0
          : 1
        : b.name === undefined
          ? -1
          : a.name.localeCompare(b.name),
    )
    .map(({ key, count, name }) => ({
      value: key,
      label: `${name ?? `Unknown person ${++unknown}`} (${count})`,
    }));
  const unnamed = counts.get(NO_PERSON);
  return [
    { value: "", label: "Everyone" },
    ...people,
    ...(unnamed
      ? [{ value: NO_PERSON, label: `No named person (${unnamed})` }]
      : []),
  ];
}

function EventCard({
  event,
  who,
}: {
  event: EventLogEvent;
  who: string | undefined;
}) {
  return (
    <Card
      withBorder
      padding="sm"
      radius="md"
      role="group"
      aria-label={`${eventTitle(event.name)}, event ${event.version}`}
    >
      <Stack gap="xs">
        <Group
          justify="space-between"
          wrap="nowrap"
          align="flex-start"
          gap="sm"
        >
          <Text size="sm" fw={600}>
            {eventTitle(event.name)}
          </Text>
          <Badge
            size="sm"
            variant="default"
            radius="sm"
            style={{ flexShrink: 0 }}
          >
            #{event.version}
          </Badge>
        </Group>
        <Text size="sm" c={event.summary ? undefined : "dimmed"}>
          {event.summary ?? "No further detail recorded."}
        </Text>
        <Group gap="xs" wrap="wrap" justify="space-between">
          <Group gap="xs" wrap="nowrap">
            {who ? (
              <>
                <Avatar size={20} radius="xl" name={who} color="initials" />
                <Text size="xs" c="dimmed">
                  By <strong>{who}</strong>
                </Text>
              </>
            ) : (
              <Text size="xs" c="dimmed" fs="italic">
                {actorNote(event.actor)}
              </Text>
            )}
          </Group>
          <Text
            size="xs"
            c="dimmed"
            component="time"
            dateTime={event.recordedAt}
          >
            {formatRecordedAt(event.recordedAt)}
          </Text>
        </Group>
        {event.payload != null && (
          <ScrollArea type="auto" mah={320}>
            <Code block>{JSON.stringify(event.payload, null, 2)}</Code>
          </ScrollArea>
        )}
      </Stack>
    </Card>
  );
}

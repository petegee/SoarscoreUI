// The inline confirm step before a command (engineering-rigour.md WI-3): ask
// in place, then send the one command on "Yes" (law 5), or step back on "No".
// Built once here in its two shapes:
// - InlineConfirm: a panel in place of the button that asked, for a
//   command with consequences worth spelling out (complete, finalise, accept
//   or reject the draw);
// - InlineConfirmRow: a list row whose action turns into Yes and No in
//   place, with the question underneath (withdraw, remove, clear).
// The failure shown is the caller's, already in words (explainCommandFailure).

import { Alert, Button, Group, Stack, Text, type ButtonProps, type MantineColor } from '@mantine/core'
import { useState, type ReactNode } from 'react'

/** The confirming button: its words, and an accessible name when the words alone are ambiguous in a list. */
export interface ConfirmAction {
  label: string
  ariaLabel?: string
  color?: MantineColor
}

function YesNo({
  confirm,
  cancelLabel = 'No',
  pending,
  disabled,
  submit,
  onConfirm,
  onCancel,
  extra,
  size,
  compact,
  wrap = compact ? 'nowrap' : 'wrap',
}: {
  confirm: ConfirmAction
  cancelLabel?: string
  pending: boolean
  disabled?: boolean
  submit?: boolean
  onConfirm?: () => void
  onCancel: () => void
  extra?: ReactNode
  size?: ButtonProps['size']
  compact: boolean
  wrap?: 'wrap' | 'nowrap'
}) {
  return (
    // Yes and No sit a finger's width apart even in a list row: a gloved
    // thumb must not land on the other one (engineering-rigour.md WI-1).
    <Group gap={compact ? 8 : 'xs'} wrap={wrap}>
      <Button
        size={size}
        type={submit ? 'submit' : 'button'}
        color={confirm.color}
        loading={pending}
        disabled={disabled}
        aria-label={confirm.ariaLabel}
        onClick={submit ? undefined : onConfirm}
      >
        {confirm.label}
      </Button>
      {extra}
      {/* Once the command is sent there is nothing left to cancel. */}
      <Button size={size} variant="default" disabled={pending} onClick={onCancel}>
        {cancelLabel}
      </Button>
    </Group>
  )
}

/**
 * A failure, or several, as alerts: each one the caller has already put in
 * words. In the tinted panel (`sm`) they take the panel's own text colour, in
 * bold: no red reaches 4.5:1 on every tint (link-sign-in.md WI-4).
 */
function Failures({ errors, size }: { errors: ReactNode[]; size: 'xs' | 'sm' }) {
  // Keyed by place in the caller's list, so one failure clearing never
  // re-keys another onto its node.
  return errors.map((error, index) =>
    error === undefined || error === null || error === false || error === '' ? null : (
      <Text
        key={index}
        size={size}
        c={size === 'sm' ? undefined : 'var(--mantine-color-error)'}
        fw={size === 'sm' ? 600 : undefined}
        role="alert"
      >
        {error}
      </Text>
    ),
  )
}

/**
 * The confirm panel, shown while the caller is confirming. `children` says
 * what the command will do (and holds any input it needs); `errors` are its
 * failures in words. Inside a form, `submit` makes "Yes" the form's submit.
 */
export function InlineConfirm({
  title,
  color = 'blue',
  children,
  errors = [],
  confirm,
  cancelLabel,
  pending,
  disabled,
  submit,
  onConfirm,
  onCancel,
  extraAction,
  footer,
}: {
  title: string
  color?: MantineColor
  children: ReactNode
  errors?: ReactNode[]
  confirm: ConfirmAction
  cancelLabel?: string
  pending: boolean
  disabled?: boolean
  submit?: boolean
  onConfirm?: () => void
  onCancel: () => void
  /** Another way to go ahead, shown between Yes and No. */
  extraAction?: ReactNode
  /** A note under the buttons. */
  footer?: ReactNode
}) {
  return (
    <Alert color={color} title={title} role="group">
      <Stack gap="sm">
        {children}
        <Failures errors={errors} size="sm" />
        <YesNo
          confirm={confirm}
          cancelLabel={cancelLabel}
          pending={pending}
          disabled={disabled}
          submit={submit}
          onConfirm={onConfirm}
          onCancel={onCancel}
          extra={extraAction}
          compact={false}
        />
        {footer}
      </Stack>
    </Alert>
  )
}

/**
 * A list row (`role="listitem"`, named `label`) whose action asks first. The
 * action becomes Yes and No in place, with `question` underneath, until the
 * command succeeds (`onConfirm` gets the step's `close`) or No is pressed.
 * With no `trigger`, the row offers no action, only `idle`, and stops asking.
 */
export function InlineConfirmRow({
  label,
  children,
  wrap = 'nowrap',
  idle,
  trigger,
  question,
  confirm,
  pending,
  error,
  otherErrors = [],
  onConfirm,
  role = 'listitem',
}: {
  label: string
  /** The row's own content, on the left. */
  children: ReactNode
  wrap?: 'wrap' | 'nowrap'
  /** Shown on the right beside the trigger while not confirming. */
  idle?: ReactNode
  /** The button that asks. */
  trigger?: ConfirmAction
  question: string
  confirm: ConfirmAction
  pending: boolean
  /** This command's failure, in words. */
  error?: ReactNode
  /** Failures of the row's other commands, in words. */
  otherErrors?: ReactNode[]
  onConfirm: (close: () => void) => void
  /**
   * The wrapper's role. `listitem` (the default) inside a `role="list"`; a
   * field table's cell (which has no list parent) passes `group` instead.
   */
  role?: 'listitem' | 'group'
}) {
  const [confirming, setConfirming] = useState(false)
  const close = () => setConfirming(false)
  // A row that no longer offers its action (now withdrawn, now frozen) stops asking.
  const open = confirming && trigger !== undefined
  const failed = error !== undefined && error !== null && error !== false && error !== ''

  const asking = trigger && (
    <Button
      size="compact-sm"
      variant="light"
      color={trigger.color ?? 'red'}
      aria-label={trigger.ariaLabel}
      onClick={() => setConfirming(true)}
    >
      {trigger.label}
    </Button>
  )

  return (
    <Stack gap={2} role={role} aria-label={label}>
      <Group justify="space-between" wrap={wrap} gap="xs">
        {children}
        {open ? (
          <YesNo
            confirm={{ color: 'red', ...confirm }}
            pending={pending}
            onConfirm={() => onConfirm(close)}
            onCancel={close}
            size="compact-sm"
            compact
            wrap={wrap}
          />
        ) : idle ? (
          <Group gap={8} wrap={wrap}>
            {idle}
            {asking}
          </Group>
        ) : (
          asking
        )}
      </Group>
      {open && !failed && (
        <Text size="xs" c="dimmed">
          {question}
        </Text>
      )}
      <Failures errors={[...otherErrors, error]} size="xs" />
    </Stack>
  )
}

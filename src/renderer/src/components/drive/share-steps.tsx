import { useId, useState, type FormEvent, type ReactNode } from 'react'

import type { DriveRecipient, DriveShareRole } from '@shared/ipc'

import { ShareRoleSelect } from '@renderer/components/drive/ShareRoleSelect'
import { StepLayout, type StepBack } from '@renderer/components/drive/StepLayout'
import { Banner } from '@renderer/components/ui/banner'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { Icon } from '@renderer/components/ui/icon'
import { ListItem } from '@renderer/components/ui/list-item'
import { TextField } from '@renderer/components/ui/text-field'
import { isValidEmail, SIMPLE_ROLE_OPTIONS } from '@renderer/lib/drive-sharing'
import {
  displayName,
  samePerson,
  type Invitee,
  type Person,
  type ShareOutcome
} from '@renderer/lib/share-people'

const DEFAULT_ROLE: DriveShareRole = 'reader'

export function Question({ children }: { children: string }): React.JSX.Element {
  return (
    <h2 className="text-[30px] leading-tight font-semibold tracking-tight text-balance">
      {children}
    </h2>
  )
}

export function WorkingStep({ title }: { title: string }): React.JSX.Element {
  return (
    <div
      data-testid="share-working"
      role="status"
      className="flex min-h-[260px] flex-col items-center justify-center gap-4 text-center text-lg"
    >
      <Icon name="progress_activity" size={44} className="animate-spin text-primary" />
      <p className="font-semibold">{title}</p>
      <p className="text-base text-on-surface-variant">Non chiudere il programma.</p>
    </div>
  )
}

function recentHint(person: Person, latest: boolean): string | undefined {
  const parts = [person.name ? person.email : null, latest ? "l'ultima volta" : null]
  return parts.filter((part) => part !== null).join(' · ') || undefined
}

type PersonRowProps = {
  person: Person
  hint: string | undefined
  invitee: Invitee | undefined
  index: number
  onToggle: () => void
  onRoleChange: (role: DriveShareRole) => void
}

function PersonRow({
  person,
  hint,
  invitee,
  index,
  onToggle,
  onRoleChange
}: PersonRowProps): React.JSX.Element {
  const checkboxId = useId()
  const name = displayName(person)
  return (
    <ListItem
      className="min-h-[64px] px-3 py-2"
      leading={
        <Checkbox
          id={checkboxId}
          checked={invitee !== undefined}
          data-testid={`share-person-${index}`}
          className="size-[22px]"
          onCheckedChange={onToggle}
        />
      }
      headline={
        <label htmlFor={checkboxId} className="cursor-pointer text-[17px]">
          {name}
        </label>
      }
      supporting={hint}
      trailing={
        invitee && (
          <ShareRoleSelect
            label={`Cosa può fare ${name}`}
            value={invitee.role}
            options={SIMPLE_ROLE_OPTIONS}
            testId={`share-role-${index}`}
            className="h-11 w-[170px] text-base"
            onValueChange={onRoleChange}
          />
        )
      }
    />
  )
}

type PeopleStepProps = {
  aside?: ReactNode
  recent: ReadonlyArray<DriveRecipient>
  initial: ReadonlyArray<Invitee>
  folderName: string
  nextLabel: string
  skipLabel?: string
  back: StepBack
  onNext: (people: ReadonlyArray<Invitee>) => void
  onSkip?: () => void
}

function merged(recent: ReadonlyArray<Person>, extra: ReadonlyArray<Person>): Person[] {
  return [
    ...recent,
    ...extra.filter((person) => !recent.some((known) => samePerson(known, person)))
  ]
}

function toPerson({ email, name }: Person): Person {
  return { email, name }
}

export function PeopleStep({
  aside,
  recent,
  initial,
  folderName,
  nextLabel,
  skipLabel,
  back,
  onNext,
  onSkip
}: PeopleStepProps): React.JSX.Element {
  const [extra, setExtra] = useState<ReadonlyArray<Person>>(() => initial.map(toPerson))
  const [selected, setSelected] = useState<ReadonlyArray<Invitee>>(initial)
  const [email, setEmail] = useState('')
  const [invalid, setInvalid] = useState(false)
  const people = merged(recent.map(toPerson), extra)
  const chosen = (person: Person): Invitee | undefined =>
    selected.find((invitee) => samePerson(invitee, person))

  function toggle(person: Person): void {
    setSelected(
      chosen(person)
        ? selected.filter((invitee) => !samePerson(invitee, person))
        : [...selected, { ...person, role: DEFAULT_ROLE }]
    )
  }

  function changeRole(person: Person, role: DriveShareRole): void {
    setSelected(
      selected.map((invitee) => (samePerson(invitee, person) ? { ...invitee, role } : invitee))
    )
  }

  function addTyped(): ReadonlyArray<Invitee> | null {
    const address = email.trim()
    if (address === '') {
      return selected
    }
    if (!isValidEmail(address)) {
      setInvalid(true)
      return null
    }
    const person: Person = { email: address, name: null }
    const next = chosen(person) ? selected : [...selected, { ...person, role: DEFAULT_ROLE }]
    setExtra(merged(extra, [person]))
    setSelected(next)
    setEmail('')
    return next
  }

  function handleAdd(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    addTyped()
  }

  function handleNext(): void {
    const next = addTyped()
    if (next && next.length > 0) {
      onNext(next)
    }
  }

  const actions = (
    <>
      {onSkip && skipLabel && (
        <Button variant="outlined" size="lg" data-testid="share-skip" onClick={onSkip}>
          {skipLabel}
        </Button>
      )}
      <Button
        size="lg"
        data-testid="share-next"
        disabled={selected.length === 0 && email.trim() === ''}
        onClick={handleNext}
      >
        <Icon name="send" size={20} />
        {nextLabel}
      </Button>
    </>
  )

  return (
    <StepLayout aside={aside} back={back} actions={actions}>
      <Question>Con chi vuoi condividere la cartella?</Question>
      <p className="text-lg text-pretty text-on-surface-variant" data-testid="share-folder-note">
        {`Condividi la cartella «${folderName}». Google manderà a ognuno un'email con il link.`}
      </p>
      <form noValidate className="flex items-start gap-3" onSubmit={handleAdd}>
        <TextField
          label="Indirizzo email"
          type="email"
          autoComplete="off"
          value={email}
          error={invalid}
          supportingText={invalid ? 'Scrivi un indirizzo email valido.' : undefined}
          containerClassName="min-w-0 flex-1"
          className="text-lg"
          onChange={(event) => {
            setEmail(event.target.value)
            setInvalid(false)
          }}
        />
        <Button
          type="submit"
          variant="tonal"
          size="xl"
          className="text-base"
          data-testid="share-add-person"
        >
          <Icon name="person_add" size={22} />
          Aggiungi
        </Button>
      </form>
      {people.length > 0 && (
        <div className="flex flex-col gap-1">
          <h3 className="text-sm font-semibold text-on-surface-variant">
            Spunta una o più persone
          </h3>
          <div className="rounded-lg border border-outline-variant p-1">
            {people.map((person, index) => (
              <PersonRow
                key={person.email.toLowerCase()}
                person={person}
                hint={recentHint(person, index === 0 && recent.length > 0)}
                invitee={chosen(person)}
                index={index}
                onToggle={() => toggle(person)}
                onRoleChange={(role) => changeRole(person, role)}
              />
            ))}
          </div>
        </div>
      )}
    </StepLayout>
  )
}

export function ShareFailures({ outcome }: { outcome: ShareOutcome }): React.JSX.Element | null {
  if (outcome.failed.length === 0) {
    return null
  }
  return (
    <Banner data-testid="share-failures" className="text-left text-base">
      <span className="block font-semibold">Non sono riuscito a mandarlo a:</span>
      <ul className="mt-1 list-disc pl-5">
        {outcome.failed.map(({ person, message }) => (
          <li key={person.email}>
            {displayName(person)}: {message}
          </li>
        ))}
      </ul>
    </Banner>
  )
}

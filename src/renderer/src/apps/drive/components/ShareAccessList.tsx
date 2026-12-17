import type { DrivePermission, DriveShareRole } from '@shared/ipc'

import { ShareRoleSelect } from '@renderer/apps/drive/components/ShareRoleSelect'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { ListItem } from '@renderer/components/ui/list-item'
import { RadioGroup, RadioGroupItem } from '@renderer/components/ui/radio-group'
import type { SharingEdit } from '@renderer/apps/drive/hooks/use-drive-sharing'
import { isEditable, linkState, personName, ROLE_LABELS } from '@renderer/lib/drive-sharing'

type ShareAccessListProps = {
  permissions: ReadonlyArray<DrivePermission>
  pending: boolean
  onChange: (edit: SharingEdit) => void
}

const KIND_ICONS: Readonly<Record<DrivePermission['kind'], string>> = {
  user: 'person',
  group: 'group',
  domain: 'domain',
  anyone: 'link'
}

const LINK_CHOICES = [
  {
    value: 'restricted',
    icon: 'lock',
    title: 'Solo le persone qui sopra',
    hint: 'Chi riceve il link senza essere in elenco non la apre.'
  },
  {
    value: 'anyone',
    icon: 'link',
    title: 'Chiunque abbia il link può vedere',
    hint: 'Può aprirla e vederla anche senza essere invitato.'
  }
] as const

function fixedRole(permission: DrivePermission): string {
  const label = ROLE_LABELS[permission.role]
  return permission.inherited ? `${label} · dal Drive condiviso` : label
}

function PersonRow({
  permission,
  pending,
  onChange
}: {
  permission: DrivePermission
  pending: boolean
  onChange: (edit: SharingEdit) => void
}): React.JSX.Element {
  const name = personName(permission)
  const trailing = isEditable(permission) ? (
    <>
      <ShareRoleSelect
        label={`Cosa può fare ${name}`}
        value={permission.role as DriveShareRole}
        disabled={pending}
        className="w-[170px]"
        onValueChange={(role) => onChange({ action: 'update', permissionId: permission.id, role })}
      />
      <Button
        variant="text"
        size="icon"
        aria-label={`Togli l'accesso a ${name}`}
        disabled={pending}
        onClick={() => onChange({ action: 'remove', permissionId: permission.id })}
      >
        <Icon name="person_remove" size={22} />
      </Button>
    </>
  ) : (
    <span className="text-sm text-on-surface-variant">{fixedRole(permission)}</span>
  )
  return (
    <ListItem
      className="px-2 py-2.5"
      leading={
        <span className="flex size-10 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
          <Icon name={KIND_ICONS[permission.kind]} size={22} />
        </span>
      }
      headline={name}
      supporting={permission.name && permission.email ? permission.email : undefined}
      trailing={trailing}
    />
  )
}

function LinkAccess({ permissions, pending, onChange }: ShareAccessListProps): React.JSX.Element {
  const { enabled, locked } = linkState(permissions)
  return (
    <section aria-label="Accesso con il link" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-on-surface-variant">Accesso con il link</h3>
      <RadioGroup
        value={enabled ? 'anyone' : 'restricted'}
        disabled={pending || locked}
        onValueChange={(value) => onChange({ action: 'link', enabled: value === 'anyone' })}
      >
        {LINK_CHOICES.map((choice) => (
          <RadioGroupItem key={choice.value} value={choice.value} className="justify-start">
            <Icon name={choice.icon} size={22} className="text-primary" />
            <span className="flex flex-col">
              <span className="text-[15px] font-medium">{choice.title}</span>
              <span className="text-sm text-on-surface-variant">{choice.hint}</span>
            </span>
          </RadioGroupItem>
        ))}
      </RadioGroup>
      {locked && (
        <p className="text-sm text-on-surface-variant">
          Impostato dal Drive condiviso: non si cambia da qui.
        </p>
      )}
    </section>
  )
}

export function ShareAccessList({
  permissions,
  pending,
  onChange
}: ShareAccessListProps): React.JSX.Element {
  const people = permissions.filter((permission) => permission.kind !== 'anyone')
  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Chi ha già accesso" data-testid="share-people">
        <h3 className="mb-1 text-sm font-semibold text-on-surface-variant">Chi ha già accesso</h3>
        <div className="divide-y divide-outline-variant/40">
          {people.map((permission) => (
            <PersonRow
              key={permission.id}
              permission={permission}
              pending={pending}
              onChange={onChange}
            />
          ))}
        </div>
      </section>
      <LinkAccess permissions={permissions} pending={pending} onChange={onChange} />
    </div>
  )
}

import type { DrivePermission, DriveShareRole } from '@shared/ipc'

import { ShareRoleSelect } from '@renderer/components/drive/ShareRoleSelect'
import { Button } from '@renderer/components/ui/button'
import { Icon } from '@renderer/components/ui/icon'
import { ListItem } from '@renderer/components/ui/list-item'
import { isEditable, personName, ROLE_LABELS } from '@renderer/lib/drive-sharing'

type SharePeopleListProps = {
  permissions: ReadonlyArray<DrivePermission>
  pending: boolean
  onRoleChange: (permissionId: string, role: DriveShareRole) => void
  onRemove: (permissionId: string) => void
}

const KIND_ICONS: Readonly<Record<DrivePermission['kind'], string>> = {
  user: 'person',
  group: 'group',
  domain: 'domain',
  anyone: 'link'
}

function fixedRole(permission: DrivePermission): string {
  const label = ROLE_LABELS[permission.role]
  return permission.inherited ? `${label} · dal Drive condiviso` : label
}

export function SharePeopleList({
  permissions,
  pending,
  onRoleChange,
  onRemove
}: SharePeopleListProps): React.JSX.Element {
  const people = permissions.filter((permission) => permission.kind !== 'anyone')

  return (
    <section aria-label="Chi ha accesso" data-testid="share-people">
      <h3 className="mb-1 text-sm font-semibold text-on-surface-variant">Chi ha accesso</h3>
      {people.map((permission) => {
        const name = personName(permission)
        return (
          <ListItem
            key={permission.id}
            data-testid={`share-person-${permission.id}`}
            className="px-2 py-2.5"
            leading={
              <span className="flex size-10 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                <Icon name={KIND_ICONS[permission.kind]} size={22} />
              </span>
            }
            headline={name}
            supporting={permission.name && permission.email ? permission.email : undefined}
            trailing={
              isEditable(permission) ? (
                <>
                  <ShareRoleSelect
                    label={`Ruolo di ${name}`}
                    value={permission.role as DriveShareRole}
                    disabled={pending}
                    className="w-[150px]"
                    onValueChange={(role) => onRoleChange(permission.id, role)}
                  />
                  <Button
                    variant="text"
                    size="icon"
                    aria-label={`Togli accesso a ${name}`}
                    disabled={pending}
                    onClick={() => onRemove(permission.id)}
                  >
                    <Icon name="close" size={22} />
                  </Button>
                </>
              ) : (
                <span className="text-sm text-on-surface-variant">{fixedRole(permission)}</span>
              )
            }
          />
        )
      })}
    </section>
  )
}

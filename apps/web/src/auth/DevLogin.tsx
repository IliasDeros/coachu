import { useListDevUsers } from '@/api/generated/endpoints/dev/dev'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { strings } from '@/messages/strings'

export function DevLogin({ onPick }: { onPick: (email: string) => void }) {
  const { data, isLoading, error } = useListDevUsers()
  return (
    <div className="mx-auto mt-16 max-w-md px-4">
      <h1 className="mb-1 text-2xl font-bold text-primary">{strings.brand}</h1>
      <p className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
        {strings.pickSeededUser} <Badge tone="bad">{strings.devMode}</Badge>
      </p>
      {isLoading && <p>{strings.loading}</p>}
      {error ? <p className="text-destructive">Could not load users. Is the API running in AUTH_MODE=dev?</p> : null}
      <div className="space-y-2">
        {data?.map((u) => (
          <button key={u.email} onClick={() => onPick(u.email)} className="block w-full text-left">
            <Card className="hover:bg-muted">
              <CardHeader className="pb-0">
                <CardTitle>{u.name}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">
                {u.role.replace('_', ' ')} · {u.email}
              </CardContent>
            </Card>
          </button>
        ))}
      </div>
    </div>
  )
}

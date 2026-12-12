import { useEffect, useState } from 'react'
import { Check, ChevronDown, GitBranch, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { companyWide } from '@/lib/access'
import { useAuthStore } from '@/store/authStore'
import { useAppStore } from '@/store/appStore'
import { listBranches } from '@/services/branchService'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
  DropdownMenuLabel, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

export default function BranchSelector({ onCreate }) {
  const { t } = useTranslation()
  const farm = useAuthStore((s) => s.farm)
  const user = useAuthStore((s) => s.user)
  const selectedBranchId = useAppStore((s) => s.selectedBranchId)
  const setBranch = useAppStore((s) => s.setBranch)
  const branchRevision = useAppStore((s) => s.branchRevision)
  const [branches, setBranches] = useState([])

  useEffect(() => {
    if (!farm) return
    let active = true
    listBranches(farm.id).then(({ data }) => { if (active) setBranches(data || []) })
    return () => { active = false }
  }, [farm?.id, user?.id, branchRevision])

  if (!companyWide(user)) {
    const assigned = branches.find(branch => branch.id === user?.branchId)
    return <span className="farm-branch-button"><GitBranch size={16} aria-hidden="true" />
      <span>{assigned?.name || t('ops.assignedBranch')}</span></span>
  }
  const canViewAll = true
  const visibleBranches = branches

  const current = canViewAll && selectedBranchId === 'all'
    ? { name: t('branch.all') }
    : visibleBranches.find((branch) => branch.id === selectedBranchId) || { name: t('branch.all') }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button aria-label={`${t('branch.select')}: ${current.name}`} className="farm-branch-button">
          <GitBranch className="h-4 w-4 text-forest-700" />
          <span>{current.name}</span>
          <ChevronDown className="h-4 w-4 opacity-60" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel>{t('branch.select')}</DropdownMenuLabel>
        {canViewAll && <>
          <DropdownMenuItem onSelect={() => setBranch('all')}>
            <Check className={cn('h-4 w-4', selectedBranchId === 'all' ? 'opacity-100' : 'opacity-0')} />
            <span className="font-medium">{t('branch.all')}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
        </>}
        {visibleBranches.map((branch) => (
          <DropdownMenuItem key={branch.id} onSelect={() => setBranch(branch.id)}>
            <Check className={cn('h-4 w-4', selectedBranchId === branch.id ? 'opacity-100' : 'opacity-0')} />
            <div className="flex flex-col">
              <span>{branch.name}</span>
              <span className="text-xs text-forest-700/60">{branch.location}</span>
            </div>
          </DropdownMenuItem>
        ))}
        {visibleBranches.length === 0 && (
          <div className="px-3 py-2 text-xs text-forest-700/60">{t('branch.none')}</div>
        )}
        {onCreate && <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onCreate}><Plus size={16} />{t('branch.new')}</DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

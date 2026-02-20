'use client'

import React, { useState, useCallback, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { HiOutlineDocumentText, HiOutlineClipboardDocumentCheck, HiOutlineClock, HiOutlineEnvelopeOpen } from 'react-icons/hi2'
import { FiPlus, FiTrash2, FiDownload, FiSend, FiCheck, FiX, FiChevronRight, FiFileText, FiEye, FiEdit3, FiRefreshCw, FiChevronDown, FiArrowLeft } from 'react-icons/fi'
import { BiGitCompare } from 'react-icons/bi'

// --- Constants ---
const DOC_GENERATOR_AGENT_ID = '6997e116ea437a36da81643f'
const VERSION_COMPARISON_AGENT_ID = '6997e116198ee3dea8b199f5'
const DISTRIBUTION_AGENT_ID = '6997e127d5fa166f31128740'

// --- Types ---
interface ChangeEntry {
  feature_name: string
  status: string
  priority: string
  description: string
  timeline: string
  impact: string
}

interface ArtifactFile {
  file_url: string
  name: string
  format_type: string
}

interface RoadmapDocument {
  id: string
  version_number: string
  document_title: string
  template_type: string
  created_date: string
  executive_summary: string
  document_content: string
  changes_summary: ChangeEntry[]
  next_steps: string[]
  status: 'Draft' | 'Approved' | 'Sent'
  artifact_files: ArtifactFile[]
}

interface ComparisonResult {
  comparison_title: string
  version_a: string
  version_b: string
  summary: string
  total_changes: number
  additions: { item: string; details: string; category: string }[]
  removals: { item: string; details: string; category: string }[]
  modifications: { item: string; before: string; after: string; category: string }[]
  impact_assessment: string
}

interface DistributionLog {
  recipient_email: string
  segment: string
  subject: string
  status: string
  sent_at: string
  message_preview: string
}

interface ChangeFormEntry {
  feature_name: string
  description: string
  priority: string
  timeline_start: string
  timeline_end: string
  status: string
  impact: string
}

// --- Helpers ---
function parseAgentResponse(result: any): any {
  try {
    if (!result?.response?.result) return null
    const data = result.response.result
    if (typeof data === 'string') {
      try { return JSON.parse(data) } catch { return { text: data } }
    }
    return data
  } catch { return null }
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1 font-serif">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1 font-serif">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2 font-serif">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 15)
}

function getStatusBadgeVariant(status: string): 'default' | 'secondary' | 'outline' {
  if (status === 'Approved') return 'default'
  if (status === 'Sent') return 'outline'
  return 'secondary'
}

function getStatusBadgeClass(status: string): string {
  if (status === 'Approved') return 'bg-emerald-600 text-white border-emerald-600'
  if (status === 'Sent') return 'bg-amber-500 text-white border-amber-500'
  return ''
}

function getPriorityColor(priority: string): string {
  const p = priority?.toLowerCase() ?? ''
  if (p === 'critical') return 'bg-red-100 text-red-700 border-red-200'
  if (p === 'high') return 'bg-orange-100 text-orange-700 border-orange-200'
  if (p === 'medium') return 'bg-blue-100 text-blue-700 border-blue-200'
  return 'bg-gray-100 text-gray-600 border-gray-200'
}

const emptyChangeEntry: ChangeFormEntry = {
  feature_name: '',
  description: '',
  priority: 'Medium',
  timeline_start: '',
  timeline_end: '',
  status: 'New',
  impact: '',
}

// --- Sample Data ---
const SAMPLE_DOCUMENTS: RoadmapDocument[] = [
  {
    id: 'sample-1',
    version_number: '2.1.0',
    document_title: 'Q1 2026 Product Roadmap Update',
    template_type: 'Executive Summary',
    created_date: '2026-02-18',
    executive_summary: 'This document outlines the key product changes for Q1 2026, including the launch of our new analytics dashboard, mobile app redesign, and API v3 migration. Three critical features are on track for delivery, with one high-priority item requiring additional resources.',
    document_content: '# Q1 2026 Product Roadmap Update\n\n## Executive Summary\nThis quarter focuses on three major initiatives: Analytics Dashboard 2.0, Mobile App Redesign, and API v3 Migration.\n\n## Key Changes\n\n### Analytics Dashboard 2.0\nComplete overhaul of the analytics experience with real-time data streaming, customizable widgets, and AI-powered insights.\n\n### Mobile App Redesign\nNew design system implementation with improved navigation, offline support, and biometric authentication.\n\n### API v3 Migration\nBackward-compatible migration path with improved rate limiting, webhook support, and GraphQL endpoints.\n\n## Timeline\nAll features targeted for completion by end of Q1 2026.\n\n## Risk Assessment\nThe mobile redesign has a moderate risk due to dependency on the new design system library.',
    changes_summary: [
      { feature_name: 'Analytics Dashboard 2.0', status: 'New', priority: 'Critical', description: 'Complete overhaul with real-time streaming and AI insights', timeline: 'Jan 15 - Mar 30, 2026', impact: 'High - affects all enterprise customers' },
      { feature_name: 'Mobile App Redesign', status: 'Updated', priority: 'High', description: 'New design system with offline support', timeline: 'Feb 1 - Mar 15, 2026', impact: 'Medium - improves mobile user retention by 25%' },
      { feature_name: 'API v3 Migration', status: 'New', priority: 'Medium', description: 'Backward-compatible migration with GraphQL', timeline: 'Jan 20 - Feb 28, 2026', impact: 'High - enables partner integrations' },
    ],
    next_steps: ['Finalize analytics dashboard wireframes by Feb 25', 'Complete mobile app prototype testing', 'Publish API v3 migration guide for developers', 'Schedule stakeholder review for March 5'],
    status: 'Approved',
    artifact_files: [],
  },
  {
    id: 'sample-2',
    version_number: '2.0.0',
    document_title: 'Q4 2025 Product Roadmap - Final',
    template_type: 'Detailed Technical',
    created_date: '2025-12-20',
    executive_summary: 'Final Q4 2025 roadmap documenting delivered features and deferred items. Authentication overhaul completed on time, search improvements partially shipped.',
    document_content: '# Q4 2025 Product Roadmap - Final\n\n## Delivered Features\n- Authentication system overhaul (SSO, MFA)\n- Performance optimization (40% faster page loads)\n\n## Partially Delivered\n- Search improvements (basic indexing done, AI search deferred)\n\n## Deferred to Q1 2026\n- AI-powered search suggestions\n- Advanced filtering system',
    changes_summary: [
      { feature_name: 'Authentication Overhaul', status: 'Updated', priority: 'Critical', description: 'SSO and MFA implementation completed', timeline: 'Oct 1 - Dec 15, 2025', impact: 'Security compliance requirement met' },
      { feature_name: 'Search Improvements', status: 'Updated', priority: 'High', description: 'Basic indexing shipped, AI search deferred', timeline: 'Nov 1 - Dec 30, 2025', impact: 'Partial improvement to user search experience' },
    ],
    next_steps: ['Carry forward AI search to Q1 backlog', 'Document lessons learned from Q4'],
    status: 'Sent',
    artifact_files: [],
  },
]

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">Try again</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// --- Inline Sub-Components ---

function GlassCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-[0.875rem] border border-white/20 bg-card/75 backdrop-blur-[16px] shadow-sm ${className}`}>
      {children}
    </div>
  )
}

function StatusMessage({ type, message }: { type: 'success' | 'error' | 'info'; message: string }) {
  const colors = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    error: 'bg-red-50 border-red-200 text-red-700',
    info: 'bg-blue-50 border-blue-200 text-blue-700',
  }
  return (
    <div className={`px-4 py-3 rounded-lg border text-sm ${colors[type]}`}>
      <div className="flex items-center gap-2">
        {type === 'success' && <FiCheck className="w-4 h-4 flex-shrink-0" />}
        {type === 'error' && <FiX className="w-4 h-4 flex-shrink-0" />}
        {type === 'info' && <FiRefreshCw className="w-4 h-4 flex-shrink-0" />}
        <span>{message}</span>
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <Card className="bg-card/75 backdrop-blur-[16px] border-white/20">
      <CardHeader>
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-1/2 mt-2" />
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
        <Skeleton className="h-20 w-full mt-2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
      </CardContent>
    </Card>
  )
}

function EmailTagInput({ emails, onChange, placeholder }: { emails: string[]; onChange: (emails: string[]) => void; placeholder?: string }) {
  const [inputVal, setInputVal] = useState('')

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      const val = inputVal.trim().replace(/,$/g, '')
      if (val && val.includes('@') && !emails.includes(val)) {
        onChange([...emails, val])
        setInputVal('')
      }
    }
    if (e.key === 'Backspace' && !inputVal && emails.length > 0) {
      onChange(emails.slice(0, -1))
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5 p-2 min-h-[42px] rounded-md border border-input bg-background">
      {emails.map((email, idx) => (
        <span key={idx} className="inline-flex items-center gap-1 px-2 py-0.5 bg-secondary text-secondary-foreground rounded-md text-xs">
          {email}
          <button type="button" onClick={() => onChange(emails.filter((_, i) => i !== idx))} className="hover:text-destructive">
            <FiX className="w-3 h-3" />
          </button>
        </span>
      ))}
      <input
        type="email"
        value={inputVal}
        onChange={(e) => setInputVal(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={emails.length === 0 ? (placeholder ?? 'Type email and press Enter') : ''}
        className="flex-1 min-w-[150px] bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}

// --- Screen: Dashboard ---
function DashboardScreen({
  changes, setChanges, templateType, setTemplateType, documents, setDocuments,
  setActiveTab, setSelectedDocId, loading, setLoading, setActiveAgentId, statusMsg, setStatusMsg,
}: {
  changes: ChangeFormEntry[]
  setChanges: React.Dispatch<React.SetStateAction<ChangeFormEntry[]>>
  templateType: string
  setTemplateType: React.Dispatch<React.SetStateAction<string>>
  documents: RoadmapDocument[]
  setDocuments: React.Dispatch<React.SetStateAction<RoadmapDocument[]>>
  setActiveTab: React.Dispatch<React.SetStateAction<string>>
  setSelectedDocId: React.Dispatch<React.SetStateAction<string | null>>
  loading: boolean
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
  statusMsg: { type: 'success' | 'error' | 'info'; message: string } | null
  setStatusMsg: React.Dispatch<React.SetStateAction<{ type: 'success' | 'error' | 'info'; message: string } | null>>
}) {
  const updateChange = useCallback((index: number, field: keyof ChangeFormEntry, value: string) => {
    setChanges(prev => prev.map((c, i) => i === index ? { ...c, [field]: value } : c))
  }, [setChanges])

  const addChange = useCallback(() => {
    setChanges(prev => [...prev, { ...emptyChangeEntry }])
  }, [setChanges])

  const removeChange = useCallback((index: number) => {
    setChanges(prev => prev.filter((_, i) => i !== index))
  }, [setChanges])

  const handleGenerate = useCallback(async () => {
    const validChanges = changes.filter(c => c.feature_name.trim())
    if (validChanges.length === 0) {
      setStatusMsg({ type: 'error', message: 'Please add at least one change with a feature name.' })
      return
    }
    setLoading(true)
    setActiveAgentId(DOC_GENERATOR_AGENT_ID)
    setStatusMsg(null)

    const changesText = validChanges.map(c =>
      `Feature: ${c.feature_name}, Status: ${c.status}, Priority: ${c.priority}, Description: ${c.description}, Timeline: ${c.timeline_start ? c.timeline_start + ' to ' + c.timeline_end : 'TBD'}, Impact: ${c.impact}`
    ).join('\n')

    const message = `Generate a ${templateType} roadmap document with the following changes:\n\n${changesText}\n\nTemplate type: ${templateType}`

    try {
      const result = await callAIAgent(message, DOC_GENERATOR_AGENT_ID)
      if (result?.success) {
        const data = parseAgentResponse(result)
        if (data) {
          const newDoc: RoadmapDocument = {
            id: generateId(),
            version_number: data?.version_number ?? `1.${documents.length}.0`,
            document_title: data?.document_title ?? `${templateType} - Roadmap Update`,
            template_type: data?.template_type ?? templateType,
            created_date: data?.created_date ?? new Date().toISOString().split('T')[0],
            executive_summary: data?.executive_summary ?? '',
            document_content: data?.document_content ?? data?.text ?? '',
            changes_summary: Array.isArray(data?.changes_summary) ? data.changes_summary : [],
            next_steps: Array.isArray(data?.next_steps) ? data.next_steps : [],
            status: 'Draft',
            artifact_files: Array.isArray(result?.module_outputs?.artifact_files) ? result.module_outputs.artifact_files : [],
          }
          setDocuments(prev => [newDoc, ...prev])
          setSelectedDocId(newDoc.id)
          setStatusMsg({ type: 'success', message: `Document "${newDoc.document_title}" generated successfully.` })
          setTimeout(() => {
            setActiveTab('review')
          }, 800)
        } else {
          setStatusMsg({ type: 'error', message: 'Could not parse the agent response.' })
        }
      } else {
        setStatusMsg({ type: 'error', message: result?.error ?? 'Failed to generate document.' })
      }
    } catch {
      setStatusMsg({ type: 'error', message: 'Network error. Please try again.' })
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [changes, templateType, documents.length, setDocuments, setSelectedDocId, setActiveTab, setLoading, setActiveAgentId, setStatusMsg])

  const templates = [
    { label: 'Executive Summary', desc: 'High-level overview for leadership' },
    { label: 'Detailed Technical', desc: 'In-depth technical specifications' },
    { label: 'Sprint-level', desc: 'Sprint-by-sprint breakdown' },
  ]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-6">
        <GlassCard className="p-6">
          <h2 className="text-lg font-semibold font-serif tracking-tight mb-1">Roadmap Changes</h2>
          <p className="text-sm text-muted-foreground mb-5">Add the changes you want to include in the roadmap document.</p>

          <div className="mb-6">
            <Label className="text-sm font-medium mb-2 block">Template Type</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {templates.map(t => (
                <button key={t.label} type="button" onClick={() => setTemplateType(t.label)} className={`p-3 rounded-lg border text-left transition-all duration-200 ${templateType === t.label ? 'border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20' : 'border-border hover:border-primary/40 bg-card/50'}`}>
                  <span className="block text-sm font-medium">{t.label}</span>
                  <span className="block text-xs text-muted-foreground mt-0.5">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <Separator className="my-5" />

          <div className="space-y-5">
            {changes.map((change, idx) => (
              <div key={idx} className="relative p-4 rounded-lg border border-border/60 bg-background/50">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Change {idx + 1}</span>
                  {changes.length > 1 && (
                    <button type="button" onClick={() => removeChange(idx)} className="text-muted-foreground hover:text-destructive transition-colors">
                      <FiTrash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <Label className="text-xs mb-1 block">Feature Name *</Label>
                    <Input placeholder="e.g., Analytics Dashboard 2.0" value={change.feature_name} onChange={(e) => updateChange(idx, 'feature_name', e.target.value)} />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-xs mb-1 block">Description</Label>
                    <Textarea placeholder="Describe the change in detail..." value={change.description} onChange={(e) => updateChange(idx, 'description', e.target.value)} rows={2} />
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block">Priority</Label>
                    <Select value={change.priority} onValueChange={(val) => updateChange(idx, 'priority', val)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Critical">Critical</SelectItem>
                        <SelectItem value="High">High</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block">Status</Label>
                    <Select value={change.status} onValueChange={(val) => updateChange(idx, 'status', val)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="New">New</SelectItem>
                        <SelectItem value="Updated">Updated</SelectItem>
                        <SelectItem value="Removed">Removed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block">Start Date</Label>
                    <Input type="date" value={change.timeline_start} onChange={(e) => updateChange(idx, 'timeline_start', e.target.value)} />
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block">End Date</Label>
                    <Input type="date" value={change.timeline_end} onChange={(e) => updateChange(idx, 'timeline_end', e.target.value)} />
                  </div>
                  <div className="sm:col-span-2">
                    <Label className="text-xs mb-1 block">Impact Notes</Label>
                    <Textarea placeholder="Describe the expected impact..." value={change.impact} onChange={(e) => updateChange(idx, 'impact', e.target.value)} rows={2} />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <Button variant="outline" onClick={addChange} className="mt-4 w-full sm:w-auto">
            <FiPlus className="w-4 h-4 mr-2" /> Add Another Change
          </Button>

          <Separator className="my-5" />

          {statusMsg && <div className="mb-3"><StatusMessage type={statusMsg.type} message={statusMsg.message} /></div>}

          <Button onClick={handleGenerate} disabled={loading} className="w-full h-11 text-sm font-medium">
            {loading ? (
              <><FiRefreshCw className="w-4 h-4 mr-2 animate-spin" /> Generating Document...</>
            ) : (
              <><FiFileText className="w-4 h-4 mr-2" /> Generate Document</>
            )}
          </Button>
        </GlassCard>

        {loading && <SkeletonCard />}
      </div>

      <div className="space-y-4">
        <GlassCard className="p-5">
          <h3 className="text-sm font-semibold font-serif mb-3">Recent Versions</h3>
          {documents.length === 0 ? (
            <div className="text-center py-8">
              <HiOutlineDocumentText className="w-10 h-10 mx-auto text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">No documents yet.</p>
              <p className="text-xs text-muted-foreground mt-1">Generate your first roadmap document to get started.</p>
            </div>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-2 pr-2">
                {documents.map(doc => (
                  <button key={doc.id} type="button" onClick={() => { setSelectedDocId(doc.id); setActiveTab('review') }} className="w-full text-left p-3 rounded-lg border border-border/50 hover:border-primary/30 hover:bg-primary/5 transition-all duration-200">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-mono text-muted-foreground">v{doc.version_number}</span>
                      <Badge variant={getStatusBadgeVariant(doc.status)} className={getStatusBadgeClass(doc.status)}>{doc.status}</Badge>
                    </div>
                    <p className="text-sm font-medium truncate">{doc.document_title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-muted-foreground">{doc.created_date}</span>
                      <span className="text-xs text-muted-foreground">{doc.template_type}</span>
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          )}
        </GlassCard>
      </div>
    </div>
  )
}

// --- Screen: Document Review ---
function DocumentReviewScreen({
  documents, setDocuments, selectedDocId, setSelectedDocId, setActiveTab,
  loading, setLoading, activeAgentId, setActiveAgentId, statusMsg, setStatusMsg,
}: {
  documents: RoadmapDocument[]
  setDocuments: React.Dispatch<React.SetStateAction<RoadmapDocument[]>>
  selectedDocId: string | null
  setSelectedDocId: React.Dispatch<React.SetStateAction<string | null>>
  setActiveTab: React.Dispatch<React.SetStateAction<string>>
  loading: boolean
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
  statusMsg: { type: 'success' | 'error' | 'info'; message: string } | null
  setStatusMsg: React.Dispatch<React.SetStateAction<{ type: 'success' | 'error' | 'info'; message: string } | null>>
}) {
  const [compVersionA, setCompVersionA] = useState('')
  const [compVersionB, setCompVersionB] = useState('')
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null)
  const [showComparison, setShowComparison] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({ summary: true, changes: true, nextSteps: true, files: true })

  const selectedDoc = documents.find(d => d.id === selectedDocId)

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }))
  }

  const handleApprove = useCallback(() => {
    if (!selectedDocId) return
    setDocuments(prev => prev.map(d => d.id === selectedDocId ? { ...d, status: 'Approved' as const } : d))
    setStatusMsg({ type: 'success', message: 'Document approved successfully.' })
  }, [selectedDocId, setDocuments, setStatusMsg])

  const handleCompare = useCallback(async () => {
    if (!compVersionA || !compVersionB) {
      setStatusMsg({ type: 'error', message: 'Please select two versions to compare.' })
      return
    }
    const docA = documents.find(d => d.id === compVersionA)
    const docB = documents.find(d => d.id === compVersionB)
    if (!docA || !docB) return

    setLoading(true)
    setActiveAgentId(VERSION_COMPARISON_AGENT_ID)
    setStatusMsg(null)

    const message = `Compare version ${docA.version_number} "${docA.document_title}" with version ${docB.version_number} "${docB.document_title}".\n\nVersion A content:\n${docA.document_content}\n\nVersion A changes: ${JSON.stringify(docA.changes_summary)}\n\nVersion B content:\n${docB.document_content}\n\nVersion B changes: ${JSON.stringify(docB.changes_summary)}`

    try {
      const result = await callAIAgent(message, VERSION_COMPARISON_AGENT_ID)
      if (result?.success) {
        const data = parseAgentResponse(result)
        if (data) {
          setComparisonResult({
            comparison_title: data?.comparison_title ?? `${docA.version_number} vs ${docB.version_number}`,
            version_a: data?.version_a ?? docA.version_number,
            version_b: data?.version_b ?? docB.version_number,
            summary: data?.summary ?? '',
            total_changes: data?.total_changes ?? 0,
            additions: Array.isArray(data?.additions) ? data.additions : [],
            removals: Array.isArray(data?.removals) ? data.removals : [],
            modifications: Array.isArray(data?.modifications) ? data.modifications : [],
            impact_assessment: data?.impact_assessment ?? '',
          })
          setShowComparison(true)
          setStatusMsg({ type: 'success', message: 'Version comparison completed.' })
        }
      } else {
        setStatusMsg({ type: 'error', message: result?.error ?? 'Comparison failed.' })
      }
    } catch {
      setStatusMsg({ type: 'error', message: 'Network error during comparison.' })
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [compVersionA, compVersionB, documents, setLoading, setActiveAgentId, setStatusMsg])

  if (!selectedDoc) {
    return (
      <GlassCard className="p-8 text-center">
        <HiOutlineClipboardDocumentCheck className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
        <h3 className="text-lg font-serif font-semibold mb-1">No Document Selected</h3>
        <p className="text-sm text-muted-foreground mb-4">Select a document from the Dashboard or Version History to review it here.</p>
        <Button variant="outline" onClick={() => setActiveTab('dashboard')}>
          <FiArrowLeft className="w-4 h-4 mr-2" /> Go to Dashboard
        </Button>
      </GlassCard>
    )
  }

  return (
    <div className="space-y-6">
      <GlassCard className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-3 mb-1 flex-wrap">
              <h2 className="text-xl font-serif font-bold tracking-tight">{selectedDoc.document_title}</h2>
              <Badge variant={getStatusBadgeVariant(selectedDoc.status)} className={getStatusBadgeClass(selectedDoc.status)}>{selectedDoc.status}</Badge>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="font-mono">v{selectedDoc.version_number}</span>
              <span>{selectedDoc.template_type}</span>
              <span>{selectedDoc.created_date}</span>
            </div>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            {selectedDoc.status === 'Draft' && (
              <Button onClick={handleApprove} size="sm" className="h-8">
                <FiCheck className="w-3.5 h-3.5 mr-1.5" /> Approve
              </Button>
            )}
            <Button variant="outline" size="sm" className="h-8" onClick={() => setActiveTab('dashboard')}>
              <FiEdit3 className="w-3.5 h-3.5 mr-1.5" /> Request Edits
            </Button>
          </div>
        </div>

        {statusMsg && <div className="mb-4"><StatusMessage type={statusMsg.type} message={statusMsg.message} /></div>}

        {/* Executive Summary */}
        <div className="mb-4">
          <button type="button" onClick={() => toggleSection('summary')} className="flex items-center gap-2 w-full text-left mb-2">
            {expandedSections.summary ? <FiChevronDown className="w-4 h-4 text-muted-foreground" /> : <FiChevronRight className="w-4 h-4 text-muted-foreground" />}
            <h3 className="text-sm font-semibold font-serif uppercase tracking-wide text-muted-foreground">Executive Summary</h3>
          </button>
          {expandedSections.summary && (
            <div className="pl-6 p-4 rounded-lg bg-primary/5 border border-primary/10">
              <p className="text-sm leading-relaxed">{selectedDoc.executive_summary || 'No executive summary available.'}</p>
            </div>
          )}
        </div>

        <Separator className="my-4" />

        {/* Document Content */}
        <div className="mb-4">
          <h3 className="text-sm font-semibold font-serif uppercase tracking-wide text-muted-foreground mb-3">Document Content</h3>
          <div className="p-4 rounded-lg bg-background/50 border border-border/40">
            {selectedDoc.document_content ? renderMarkdown(selectedDoc.document_content) : <p className="text-sm text-muted-foreground">No content available.</p>}
          </div>
        </div>

        <Separator className="my-4" />

        {/* Changes Summary Table */}
        <div className="mb-4">
          <button type="button" onClick={() => toggleSection('changes')} className="flex items-center gap-2 w-full text-left mb-2">
            {expandedSections.changes ? <FiChevronDown className="w-4 h-4 text-muted-foreground" /> : <FiChevronRight className="w-4 h-4 text-muted-foreground" />}
            <h3 className="text-sm font-semibold font-serif uppercase tracking-wide text-muted-foreground">Changes Summary ({(selectedDoc.changes_summary?.length ?? 0)} items)</h3>
          </button>
          {expandedSections.changes && Array.isArray(selectedDoc.changes_summary) && selectedDoc.changes_summary.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground uppercase">Feature</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground uppercase">Status</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground uppercase">Priority</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground uppercase">Timeline</th>
                    <th className="text-left py-2 px-3 text-xs font-medium text-muted-foreground uppercase">Impact</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedDoc.changes_summary.map((change, idx) => (
                    <tr key={idx} className="border-b border-border/40 hover:bg-muted/30 transition-colors">
                      <td className="py-2.5 px-3">
                        <span className="font-medium">{change?.feature_name ?? ''}</span>
                        {change?.description && <p className="text-xs text-muted-foreground mt-0.5">{change.description}</p>}
                      </td>
                      <td className="py-2.5 px-3"><Badge variant="outline" className="text-xs">{change?.status ?? ''}</Badge></td>
                      <td className="py-2.5 px-3"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs border ${getPriorityColor(change?.priority ?? '')}`}>{change?.priority ?? ''}</span></td>
                      <td className="py-2.5 px-3 text-xs text-muted-foreground">{change?.timeline ?? ''}</td>
                      <td className="py-2.5 px-3 text-xs">{change?.impact ?? ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {expandedSections.changes && (!Array.isArray(selectedDoc.changes_summary) || selectedDoc.changes_summary.length === 0) && (
            <p className="pl-6 text-sm text-muted-foreground">No changes recorded.</p>
          )}
        </div>

        <Separator className="my-4" />

        {/* Next Steps */}
        <div className="mb-4">
          <button type="button" onClick={() => toggleSection('nextSteps')} className="flex items-center gap-2 w-full text-left mb-2">
            {expandedSections.nextSteps ? <FiChevronDown className="w-4 h-4 text-muted-foreground" /> : <FiChevronRight className="w-4 h-4 text-muted-foreground" />}
            <h3 className="text-sm font-semibold font-serif uppercase tracking-wide text-muted-foreground">Next Steps</h3>
          </button>
          {expandedSections.nextSteps && (
            <div className="pl-6 space-y-2">
              {Array.isArray(selectedDoc.next_steps) && selectedDoc.next_steps.length > 0 ? (
                selectedDoc.next_steps.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <div className="w-5 h-5 rounded-full border border-primary/30 bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-xs font-medium text-primary">{idx + 1}</span>
                    </div>
                    <p className="text-sm">{step}</p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No next steps defined.</p>
              )}
            </div>
          )}
        </div>

        {/* File Downloads */}
        {Array.isArray(selectedDoc.artifact_files) && selectedDoc.artifact_files.length > 0 && (
          <>
            <Separator className="my-4" />
            <div>
              <button type="button" onClick={() => toggleSection('files')} className="flex items-center gap-2 w-full text-left mb-2">
                {expandedSections.files ? <FiChevronDown className="w-4 h-4 text-muted-foreground" /> : <FiChevronRight className="w-4 h-4 text-muted-foreground" />}
                <h3 className="text-sm font-semibold font-serif uppercase tracking-wide text-muted-foreground">Downloads</h3>
              </button>
              {expandedSections.files && (
                <div className="pl-6 flex flex-wrap gap-2">
                  {selectedDoc.artifact_files.map((file, idx) => (
                    <a key={idx} href={file?.file_url ?? '#'} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-background/50 hover:bg-primary/5 hover:border-primary/30 transition-all text-sm">
                      <FiDownload className="w-4 h-4 text-primary" />
                      <span>{file?.name ?? `File ${idx + 1}`}</span>
                      <Badge variant="secondary" className="text-xs">{file?.format_type?.toUpperCase() ?? ''}</Badge>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </GlassCard>

      {/* Version Comparison */}
      <GlassCard className="p-6">
        <h3 className="text-base font-serif font-semibold mb-4 flex items-center gap-2">
          <BiGitCompare className="w-5 h-5 text-primary" /> Version Comparison
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div>
            <Label className="text-xs mb-1 block">Version A</Label>
            <Select value={compVersionA} onValueChange={setCompVersionA}>
              <SelectTrigger><SelectValue placeholder="Select version A" /></SelectTrigger>
              <SelectContent>
                {documents.map(d => (
                  <SelectItem key={d.id} value={d.id}>v{d.version_number} - {d.document_title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs mb-1 block">Version B</Label>
            <Select value={compVersionB} onValueChange={setCompVersionB}>
              <SelectTrigger><SelectValue placeholder="Select version B" /></SelectTrigger>
              <SelectContent>
                {documents.map(d => (
                  <SelectItem key={d.id} value={d.id}>v{d.version_number} - {d.document_title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button onClick={handleCompare} disabled={loading || !compVersionA || !compVersionB} variant="outline" className="w-full sm:w-auto">
          {loading && activeAgentId === VERSION_COMPARISON_AGENT_ID ? (
            <><FiRefreshCw className="w-4 h-4 mr-2 animate-spin" /> Comparing...</>
          ) : (
            <><BiGitCompare className="w-4 h-4 mr-2" /> Compare Versions</>
          )}
        </Button>

        {loading && activeAgentId === VERSION_COMPARISON_AGENT_ID && (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-20 w-full" />
          </div>
        )}

        {showComparison && comparisonResult && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold font-serif">{comparisonResult.comparison_title}</h4>
              <Badge variant="outline" className="text-xs">{comparisonResult.total_changes} changes</Badge>
            </div>

            {comparisonResult.summary && (
              <div className="p-3 rounded-lg bg-muted/50 border border-border/40">
                {renderMarkdown(comparisonResult.summary)}
              </div>
            )}

            {/* Additions */}
            {Array.isArray(comparisonResult.additions) && comparisonResult.additions.length > 0 && (
              <div>
                <h5 className="text-xs font-medium uppercase tracking-wide text-emerald-600 mb-2 flex items-center gap-1.5">
                  <FiPlus className="w-3.5 h-3.5" /> Additions ({comparisonResult.additions.length})
                </h5>
                <div className="space-y-2">
                  {comparisonResult.additions.map((a, i) => (
                    <div key={i} className="p-3 rounded-lg border-l-4 border-l-emerald-400 bg-emerald-50/50 border border-emerald-100">
                      <p className="text-sm font-medium">{a?.item ?? ''}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{a?.details ?? ''}</p>
                      {a?.category && <Badge variant="secondary" className="text-xs mt-1">{a.category}</Badge>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Removals */}
            {Array.isArray(comparisonResult.removals) && comparisonResult.removals.length > 0 && (
              <div>
                <h5 className="text-xs font-medium uppercase tracking-wide text-red-600 mb-2 flex items-center gap-1.5">
                  <FiX className="w-3.5 h-3.5" /> Removals ({comparisonResult.removals.length})
                </h5>
                <div className="space-y-2">
                  {comparisonResult.removals.map((r, i) => (
                    <div key={i} className="p-3 rounded-lg border-l-4 border-l-red-400 bg-red-50/50 border border-red-100">
                      <p className="text-sm font-medium">{r?.item ?? ''}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{r?.details ?? ''}</p>
                      {r?.category && <Badge variant="secondary" className="text-xs mt-1">{r.category}</Badge>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Modifications */}
            {Array.isArray(comparisonResult.modifications) && comparisonResult.modifications.length > 0 && (
              <div>
                <h5 className="text-xs font-medium uppercase tracking-wide text-amber-600 mb-2 flex items-center gap-1.5">
                  <FiEdit3 className="w-3.5 h-3.5" /> Modifications ({comparisonResult.modifications.length})
                </h5>
                <div className="space-y-2">
                  {comparisonResult.modifications.map((m, i) => (
                    <div key={i} className="p-3 rounded-lg border-l-4 border-l-amber-400 bg-amber-50/50 border border-amber-100">
                      <p className="text-sm font-medium">{m?.item ?? ''}</p>
                      <div className="grid grid-cols-2 gap-2 mt-1.5">
                        <div className="text-xs"><span className="text-muted-foreground">Before: </span>{m?.before ?? ''}</div>
                        <div className="text-xs"><span className="text-muted-foreground">After: </span>{m?.after ?? ''}</div>
                      </div>
                      {m?.category && <Badge variant="secondary" className="text-xs mt-1">{m.category}</Badge>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Impact Assessment */}
            {comparisonResult.impact_assessment && (
              <div className="p-4 rounded-lg bg-muted/30 border border-border/40">
                <h5 className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-2">Impact Assessment</h5>
                {renderMarkdown(comparisonResult.impact_assessment)}
              </div>
            )}
          </div>
        )}
      </GlassCard>
    </div>
  )
}

// --- Screen: Version History ---
function VersionHistoryScreen({
  documents, setSelectedDocId, setActiveTab,
}: {
  documents: RoadmapDocument[]
  setSelectedDocId: React.Dispatch<React.SetStateAction<string | null>>
  setActiveTab: React.Dispatch<React.SetStateAction<string>>
}) {
  const [filterStatus, setFilterStatus] = useState('all')
  const [filterTemplate, setFilterTemplate] = useState('all')

  const filteredDocs = documents.filter(d => {
    if (filterStatus !== 'all' && d.status !== filterStatus) return false
    if (filterTemplate !== 'all' && d.template_type !== filterTemplate) return false
    return true
  })

  return (
    <div className="space-y-4">
      <GlassCard className="p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Label className="text-xs whitespace-nowrap">Status:</Label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-[130px] h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="Draft">Draft</SelectItem>
                <SelectItem value="Approved">Approved</SelectItem>
                <SelectItem value="Sent">Sent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-xs whitespace-nowrap">Template:</Label>
            <Select value={filterTemplate} onValueChange={setFilterTemplate}>
              <SelectTrigger className="w-[160px] h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Templates</SelectItem>
                <SelectItem value="Executive Summary">Executive Summary</SelectItem>
                <SelectItem value="Detailed Technical">Detailed Technical</SelectItem>
                <SelectItem value="Sprint-level">Sprint-level</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <span className="text-xs text-muted-foreground ml-auto">{filteredDocs.length} document{filteredDocs.length !== 1 ? 's' : ''}</span>
        </div>
      </GlassCard>

      <GlassCard className="p-0 overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="text-center py-12">
            <HiOutlineClock className="w-10 h-10 mx-auto text-muted-foreground/40 mb-2" />
            <p className="text-sm text-muted-foreground">No documents match your filters.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">Version</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">Title</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">Date</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">Template</th>
                  <th className="text-left py-3 px-4 text-xs font-medium text-muted-foreground uppercase">Status</th>
                  <th className="text-right py-3 px-4 text-xs font-medium text-muted-foreground uppercase">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.map(doc => (
                  <tr key={doc.id} className="border-b border-border/40 hover:bg-muted/20 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs">v{doc.version_number}</td>
                    <td className="py-3 px-4 font-medium max-w-[250px] truncate">{doc.document_title}</td>
                    <td className="py-3 px-4 text-xs text-muted-foreground">{doc.created_date}</td>
                    <td className="py-3 px-4"><Badge variant="secondary" className="text-xs">{doc.template_type}</Badge></td>
                    <td className="py-3 px-4"><Badge variant={getStatusBadgeVariant(doc.status)} className={getStatusBadgeClass(doc.status)}>{doc.status}</Badge></td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => { setSelectedDocId(doc.id); setActiveTab('review') }}>
                          <FiEye className="w-3.5 h-3.5" />
                        </Button>
                        {Array.isArray(doc.artifact_files) && doc.artifact_files.length > 0 && (
                          <a href={doc.artifact_files[0]?.file_url ?? '#'} target="_blank" rel="noopener noreferrer">
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0">
                              <FiDownload className="w-3.5 h-3.5" />
                            </Button>
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  )
}

// --- Screen: Distribution ---
function DistributionScreen({
  documents, setDocuments, loading, setLoading, activeAgentId, setActiveAgentId, statusMsg, setStatusMsg,
}: {
  documents: RoadmapDocument[]
  setDocuments: React.Dispatch<React.SetStateAction<RoadmapDocument[]>>
  loading: boolean
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
  activeAgentId: string | null
  setActiveAgentId: React.Dispatch<React.SetStateAction<string | null>>
  statusMsg: { type: 'success' | 'error' | 'info'; message: string } | null
  setStatusMsg: React.Dispatch<React.SetStateAction<{ type: 'success' | 'error' | 'info'; message: string } | null>>
}) {
  const [segments, setSegments] = useState<Record<string, string[]>>({
    Engineering: [],
    Leadership: [],
    Clients: [],
  })
  const [customSegmentName, setCustomSegmentName] = useState('')
  const [selectedDocForDist, setSelectedDocForDist] = useState('')
  const [emailSubject, setEmailSubject] = useState('')
  const [emailBody, setEmailBody] = useState('')
  const [distLogs, setDistLogs] = useState<DistributionLog[]>([])
  const [showCustomSegment, setShowCustomSegment] = useState(false)

  const approvedDocs = documents.filter(d => d.status === 'Approved' || d.status === 'Sent')

  const allRecipients = Object.entries(segments).flatMap(([seg, emails]) =>
    emails.map(email => ({ email, segment: seg }))
  )

  const addCustomSegment = useCallback(() => {
    const name = customSegmentName.trim()
    if (name && !segments[name]) {
      setSegments(prev => ({ ...prev, [name]: [] }))
      setCustomSegmentName('')
      setShowCustomSegment(false)
    }
  }, [customSegmentName, segments])

  const handleSendDistribution = useCallback(async () => {
    if (!selectedDocForDist) {
      setStatusMsg({ type: 'error', message: 'Please select a document to distribute.' })
      return
    }
    if (allRecipients.length === 0) {
      setStatusMsg({ type: 'error', message: 'Please add at least one recipient email address.' })
      return
    }
    if (!emailSubject.trim()) {
      setStatusMsg({ type: 'error', message: 'Please enter a subject line.' })
      return
    }

    const doc = documents.find(d => d.id === selectedDocForDist)
    if (!doc) return

    setLoading(true)
    setActiveAgentId(DISTRIBUTION_AGENT_ID)
    setStatusMsg(null)

    const recipientsList = allRecipients.map(r => `${r.email} (${r.segment})`).join(', ')
    const message = `Send roadmap document via email.\n\nSubject: ${emailSubject}\n\nRecipients: ${recipientsList}\n\nDocument Title: ${doc.document_title}\nVersion: ${doc.version_number}\n\n${emailBody ? `Custom Message:\n${emailBody}\n\n` : ''}Document Content:\n${doc.executive_summary}\n\n${doc.document_content}`

    try {
      const result = await callAIAgent(message, DISTRIBUTION_AGENT_ID)
      if (result?.success) {
        const data = parseAgentResponse(result)
        if (data) {
          const sentEmails: DistributionLog[] = Array.isArray(data?.emails_sent)
            ? data.emails_sent.map((e: any) => ({
                recipient_email: e?.recipient_email ?? '',
                segment: e?.segment ?? '',
                subject: e?.subject ?? emailSubject,
                status: e?.status ?? 'Delivered',
                sent_at: e?.sent_at ?? new Date().toISOString(),
                message_preview: e?.message_preview ?? '',
              }))
            : allRecipients.map(r => ({
                recipient_email: r.email,
                segment: r.segment,
                subject: emailSubject,
                status: 'Delivered',
                sent_at: new Date().toISOString(),
                message_preview: emailBody || doc.executive_summary?.slice(0, 100) ?? '',
              }))

          setDistLogs(prev => [...sentEmails, ...prev])
          setDocuments(prev => prev.map(d => d.id === selectedDocForDist ? { ...d, status: 'Sent' as const } : d))

          const totalSent = data?.total_sent ?? sentEmails.length
          const failedCount = Array.isArray(data?.failed_emails) ? data.failed_emails.length : 0
          const summary = data?.distribution_summary ?? `${totalSent} email(s) sent successfully.`

          setStatusMsg({
            type: failedCount > 0 ? 'info' : 'success',
            message: summary + (failedCount > 0 ? ` ${failedCount} failed.` : ''),
          })
        }
      } else {
        setStatusMsg({ type: 'error', message: result?.error ?? 'Distribution failed.' })
      }
    } catch {
      setStatusMsg({ type: 'error', message: 'Network error during distribution.' })
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }, [selectedDocForDist, allRecipients, emailSubject, emailBody, documents, setDocuments, setLoading, setActiveAgentId, setStatusMsg])

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        <GlassCard className="p-5">
          <h3 className="text-base font-serif font-semibold mb-4">Stakeholder Segments</h3>
          <div className="space-y-4">
            {Object.entries(segments).map(([segName, emails]) => (
              <div key={segName}>
                <div className="flex items-center justify-between mb-1.5">
                  <Label className="text-xs font-medium">{segName}</Label>
                  <span className="text-xs text-muted-foreground">{emails.length} recipient{emails.length !== 1 ? 's' : ''}</span>
                </div>
                <EmailTagInput
                  emails={emails}
                  onChange={(newEmails) => setSegments(prev => ({ ...prev, [segName]: newEmails }))}
                  placeholder={`Add ${segName.toLowerCase()} emails...`}
                />
              </div>
            ))}
          </div>

          <Separator className="my-4" />

          {showCustomSegment ? (
            <div className="flex gap-2">
              <Input placeholder="Segment name" value={customSegmentName} onChange={(e) => setCustomSegmentName(e.target.value)} className="h-8 text-sm" onKeyDown={(e) => { if (e.key === 'Enter') addCustomSegment() }} />
              <Button variant="outline" size="sm" className="h-8" onClick={addCustomSegment}>
                <FiCheck className="w-3.5 h-3.5" />
              </Button>
              <Button variant="ghost" size="sm" className="h-8" onClick={() => setShowCustomSegment(false)}>
                <FiX className="w-3.5 h-3.5" />
              </Button>
            </div>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setShowCustomSegment(true)}>
              <FiPlus className="w-3.5 h-3.5 mr-1.5" /> Add Custom Segment
            </Button>
          )}
        </GlassCard>

        <GlassCard className="p-5">
          <h3 className="text-base font-serif font-semibold mb-4">Email Configuration</h3>
          <div className="space-y-4">
            <div>
              <Label className="text-xs mb-1 block">Select Document *</Label>
              <Select value={selectedDocForDist} onValueChange={setSelectedDocForDist}>
                <SelectTrigger><SelectValue placeholder="Choose an approved document" /></SelectTrigger>
                <SelectContent>
                  {approvedDocs.length === 0 ? (
                    <SelectItem value="none" disabled>No approved documents</SelectItem>
                  ) : (
                    approvedDocs.map(d => (
                      <SelectItem key={d.id} value={d.id}>v{d.version_number} - {d.document_title}</SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs mb-1 block">Subject Line *</Label>
              <Input placeholder="e.g., Q1 2026 Product Roadmap Update" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Custom Message (optional)</Label>
              <Textarea placeholder="Add a personal message to accompany the document..." value={emailBody} onChange={(e) => setEmailBody(e.target.value)} rows={4} />
            </div>
          </div>

          {statusMsg && <div className="mt-4"><StatusMessage type={statusMsg.type} message={statusMsg.message} /></div>}

          <Button onClick={handleSendDistribution} disabled={loading || !selectedDocForDist || allRecipients.length === 0 || !emailSubject.trim()} className="w-full mt-4 h-11">
            {loading ? (
              <><FiRefreshCw className="w-4 h-4 mr-2 animate-spin" /> Sending...</>
            ) : (
              <><FiSend className="w-4 h-4 mr-2" /> Send to {allRecipients.length} Stakeholder{allRecipients.length !== 1 ? 's' : ''}</>
            )}
          </Button>
        </GlassCard>
      </div>

      <div className="space-y-4">
        <GlassCard className="p-5">
          <h3 className="text-base font-serif font-semibold mb-3">Message Preview</h3>
          {selectedDocForDist ? (
            (() => {
              const previewDoc = documents.find(d => d.id === selectedDocForDist)
              return previewDoc ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-muted/30 border border-border/40 space-y-2">
                    <div className="flex items-start gap-2 text-xs text-muted-foreground">
                      <span className="font-medium flex-shrink-0">To:</span>
                      <span className="break-all">{allRecipients.length > 0 ? allRecipients.map(r => r.email).join(', ') : 'No recipients added'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium">Subject:</span>
                      <span>{emailSubject || '(No subject)'}</span>
                    </div>
                  </div>
                  <Separator />
                  {emailBody && <p className="text-sm">{emailBody}</p>}
                  <div className="p-3 rounded-lg bg-background/50 border border-border/40">
                    <p className="text-xs font-medium text-muted-foreground mb-2">Attached Document</p>
                    <p className="text-sm font-medium">{previewDoc.document_title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">v{previewDoc.version_number} | {previewDoc.template_type}</p>
                    <p className="text-xs mt-2 text-muted-foreground line-clamp-3">{previewDoc.executive_summary}</p>
                  </div>
                </div>
              ) : null
            })()
          ) : (
            <div className="text-center py-8">
              <HiOutlineEnvelopeOpen className="w-8 h-8 mx-auto text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">Select a document to preview the email.</p>
            </div>
          )}
        </GlassCard>

        <GlassCard className="p-5">
          <h3 className="text-base font-serif font-semibold mb-3">Distribution Log</h3>
          {distLogs.length === 0 ? (
            <div className="text-center py-6">
              <p className="text-sm text-muted-foreground">No emails sent yet.</p>
            </div>
          ) : (
            <ScrollArea className="h-[300px]">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-2 px-2 font-medium text-muted-foreground uppercase">Recipient</th>
                      <th className="text-left py-2 px-2 font-medium text-muted-foreground uppercase">Segment</th>
                      <th className="text-left py-2 px-2 font-medium text-muted-foreground uppercase">Status</th>
                      <th className="text-left py-2 px-2 font-medium text-muted-foreground uppercase">Sent At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {distLogs.map((log, idx) => (
                      <tr key={idx} className="border-b border-border/30">
                        <td className="py-2 px-2">{log.recipient_email}</td>
                        <td className="py-2 px-2"><Badge variant="secondary" className="text-xs">{log.segment}</Badge></td>
                        <td className="py-2 px-2">
                          <span className={`inline-flex items-center gap-1 ${log.status?.toLowerCase() === 'delivered' || log.status?.toLowerCase() === 'sent' ? 'text-emerald-600' : log.status?.toLowerCase() === 'failed' ? 'text-red-600' : 'text-amber-600'}`}>
                            {(log.status?.toLowerCase() === 'delivered' || log.status?.toLowerCase() === 'sent') && <FiCheck className="w-3 h-3" />}
                            {log.status?.toLowerCase() === 'failed' && <FiX className="w-3 h-3" />}
                            {log.status}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-muted-foreground">{log.sent_at ? new Date(log.sent_at).toLocaleString() : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ScrollArea>
          )}
        </GlassCard>
      </div>
    </div>
  )
}

// --- Main Page Export ---
export default function Page() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [sampleData, setSampleData] = useState(false)
  const [documents, setDocuments] = useState<RoadmapDocument[]>([])
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null)
  const [changes, setChanges] = useState<ChangeFormEntry[]>([{ ...emptyChangeEntry }])
  const [templateType, setTemplateType] = useState('Executive Summary')
  const [loading, setLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)

  useEffect(() => {
    if (sampleData) {
      setDocuments(prev => {
        const hasSample = prev.some(d => d.id === 'sample-1')
        if (hasSample) return prev
        return [...SAMPLE_DOCUMENTS, ...prev]
      })
      setChanges([
        { feature_name: 'Real-time Collaboration', description: 'Add multi-user editing with cursor presence and conflict resolution', priority: 'Critical', timeline_start: '2026-03-01', timeline_end: '2026-04-15', status: 'New', impact: 'Increases team productivity by 40%' },
        { feature_name: 'Dark Mode Support', description: 'System-wide dark mode with auto-detection and manual toggle', priority: 'Medium', timeline_start: '2026-03-15', timeline_end: '2026-04-01', status: 'New', impact: 'Improves accessibility and user satisfaction' },
      ])
    } else {
      setDocuments(prev => prev.filter(d => !d.id.startsWith('sample-')))
      setChanges([{ ...emptyChangeEntry }])
    }
  }, [sampleData])

  useEffect(() => {
    setStatusMsg(null)
  }, [activeTab])

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: HiOutlineDocumentText },
    { id: 'review', label: 'Document Review', icon: HiOutlineClipboardDocumentCheck },
    { id: 'versions', label: 'Version History', icon: HiOutlineClock },
    { id: 'distribution', label: 'Distribution', icon: HiOutlineEnvelopeOpen },
  ]

  const agents = [
    { id: DOC_GENERATOR_AGENT_ID, name: 'Documentation Generator', purpose: 'Generates roadmap documents from change inputs' },
    { id: VERSION_COMPARISON_AGENT_ID, name: 'Version Comparison', purpose: 'Compares two document versions' },
    { id: DISTRIBUTION_AGENT_ID, name: 'Distribution (Gmail)', purpose: 'Sends docs to stakeholders via email' },
  ]

  return (
    <ErrorBoundary>
      <div className="min-h-screen font-sans" style={{ background: 'linear-gradient(135deg, hsl(160, 40%, 94%) 0%, hsl(180, 35%, 93%) 30%, hsl(160, 35%, 95%) 60%, hsl(140, 40%, 94%) 100%)' }}>
        <div className="flex min-h-screen">
          {/* Sidebar */}
          <aside className="hidden md:flex w-64 flex-col bg-card/60 backdrop-blur-[16px] border-r border-white/20 p-4 fixed inset-y-0 left-0 z-30">
            <div className="mb-8">
              <h1 className="text-lg font-serif font-bold tracking-tight text-foreground">Roadmap Docs</h1>
              <p className="text-xs text-muted-foreground mt-0.5 tracking-wide">Documentation Assistant</p>
            </div>

            <nav className="space-y-1 flex-1">
              {navItems.map(item => {
                const Icon = item.icon
                const isActive = activeTab === item.id
                return (
                  <button key={item.id} type="button" onClick={() => setActiveTab(item.id)} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 ${isActive ? 'bg-primary text-primary-foreground shadow-sm' : 'text-foreground hover:bg-muted/60'}`}>
                    <Icon className="w-5 h-5 flex-shrink-0" />
                    <span className="font-medium tracking-tight">{item.label}</span>
                  </button>
                )
              })}
            </nav>

            <div className="mt-auto pt-4 border-t border-border/40">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Agents</p>
              <div className="space-y-1.5">
                {agents.map(agent => (
                  <div key={agent.id} className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${activeAgentId === agent.id ? 'bg-emerald-400 animate-pulse' : 'bg-muted-foreground/30'}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{agent.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{agent.purpose}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          {/* Mobile Nav */}
          <div className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/90 backdrop-blur-[16px] border-t border-white/20 px-2 py-1.5">
            <div className="flex justify-around">
              {navItems.map(item => {
                const Icon = item.icon
                const isActive = activeTab === item.id
                return (
                  <button key={item.id} type="button" onClick={() => setActiveTab(item.id)} className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-lg text-xs transition-colors ${isActive ? 'text-primary' : 'text-muted-foreground'}`}>
                    <Icon className="w-5 h-5" />
                    <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Main Content */}
          <main className="flex-1 md:ml-64 overflow-y-auto pb-20 md:pb-0">
            <div className="sticky top-0 z-40 bg-card/50 backdrop-blur-[16px] border-b border-white/20 px-6 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-serif font-semibold tracking-tight">
                    {navItems.find(n => n.id === activeTab)?.label ?? 'Dashboard'}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {activeTab === 'dashboard' && 'Add roadmap changes and generate documentation'}
                    {activeTab === 'review' && 'Review, approve, and compare document versions'}
                    {activeTab === 'versions' && 'Browse and manage all document versions'}
                    {activeTab === 'distribution' && 'Send approved documents to stakeholders via email'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-xs text-muted-foreground">Sample Data</Label>
                  <Switch checked={sampleData} onCheckedChange={setSampleData} />
                </div>
              </div>
            </div>

            <div className="p-6">
              {activeTab === 'dashboard' && (
                <DashboardScreen
                  changes={changes}
                  setChanges={setChanges}
                  templateType={templateType}
                  setTemplateType={setTemplateType}
                  documents={documents}
                  setDocuments={setDocuments}
                  setActiveTab={setActiveTab}
                  setSelectedDocId={setSelectedDocId}
                  loading={loading}
                  setLoading={setLoading}
                  setActiveAgentId={setActiveAgentId}
                  statusMsg={statusMsg}
                  setStatusMsg={setStatusMsg}
                />
              )}
              {activeTab === 'review' && (
                <DocumentReviewScreen
                  documents={documents}
                  setDocuments={setDocuments}
                  selectedDocId={selectedDocId}
                  setSelectedDocId={setSelectedDocId}
                  setActiveTab={setActiveTab}
                  loading={loading}
                  setLoading={setLoading}
                  activeAgentId={activeAgentId}
                  setActiveAgentId={setActiveAgentId}
                  statusMsg={statusMsg}
                  setStatusMsg={setStatusMsg}
                />
              )}
              {activeTab === 'versions' && (
                <VersionHistoryScreen
                  documents={documents}
                  setSelectedDocId={setSelectedDocId}
                  setActiveTab={setActiveTab}
                />
              )}
              {activeTab === 'distribution' && (
                <DistributionScreen
                  documents={documents}
                  setDocuments={setDocuments}
                  loading={loading}
                  setLoading={setLoading}
                  activeAgentId={activeAgentId}
                  setActiveAgentId={setActiveAgentId}
                  statusMsg={statusMsg}
                  setStatusMsg={setStatusMsg}
                />
              )}
            </div>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  )
}

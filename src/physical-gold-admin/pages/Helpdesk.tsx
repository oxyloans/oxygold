import React, { useEffect, useState, useCallback, useRef } from 'react';
import { HelpCircle, Search, X, Eye, CheckCircle, Paperclip, Upload, ImageIcon, FileText, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import Table from '../components/ui/Table';
import Pagination from '../components/ui/Pagination';
import Modal from '../components/ui/Modal';
import Button from '../components/ui/Button';
import Textarea from '../components/ui/Textarea';
import {
    adminGetAllQueries,
    adminResolveQuery,
    adminUpdateQuery,
    adminUploadQueryScreenshot,
    HelpdeskQuery,
} from '../services/adminService';
import { resolveS3ImageUrl } from '../../PhysicalGold/physicalGoldData';

const getAdminId = (): number => {
    try {
        const stored = localStorage.getItem('admin');
        if (stored) {
            const d = JSON.parse(stored);
            return d?.data?.userId || d?.userId || d?.id || 11;
        }
    } catch { }
    return 11;
};

const STATUS_TABS = ['PENDING', 'COMPLETED', 'CANCELLED'];

interface PreviewDoc {
    url: string;
    fileName: string;
    isImage: boolean;
    fileExtension: string;
}

const Helpdesk: React.FC = () => {
    const [queries, setQueries] = useState<HelpdeskQuery[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('PENDING');
    const [searchTerm, setSearchTerm] = useState('');
    const [currentPage, setCurrentPage] = useState(0);
    const [totalPages, setTotalPages] = useState(0);
    const [totalElements, setTotalElements] = useState(0);
    const pageSize = 10;

    // Detail / Resolve modal
    const [selectedQuery, setSelectedQuery] = useState<HelpdeskQuery | null>(null);
    const [isDetailOpen, setIsDetailOpen] = useState(false);
    const [comments, setComments] = useState('');
    const [commentError, setCommentError] = useState('');
    const [isResolving, setIsResolving] = useState(false);
    const [isUpdating, setIsUpdating] = useState(false);
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);
    const searchWasActive = useRef(false);

    // Document Preview Modal State
    const [previewDoc, setPreviewDoc] = useState<PreviewDoc | null>(null);
    const [isFrameLoading, setIsFrameLoading] = useState(true);
    const [expandedQueries, setExpandedQueries] = useState<Record<string | number, boolean>>({});

    const toggleQueryExpand = (key: string | number, event: React.MouseEvent) => {
        event.stopPropagation();
        setExpandedQueries((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const formatQueryText = (raw?: string | null): string => {
        if (!raw) return '—';
        return raw
            .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
            .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/^\s*#{1,6}\s*/gm, '')
            .replace(/\*\*(.*?)\*\*/g, '$1')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    };

    const openDocPreview = (
        doc: {
            filePath?: string | null;
            adminUploadedFilePath?: string | null;
            fileName?: string | null;
            adminUploadedFileName?: string | null;
            documentPath?: string | null;
            documentName?: string | null;
        },
        event?: React.MouseEvent
    ) => {
        if (event) {
            event.stopPropagation();
            event.preventDefault();
        }
        const path = doc.filePath || doc.adminUploadedFilePath || doc.documentPath || '';
        const name = doc.fileName || doc.adminUploadedFileName || doc.documentName || 'Document';
        const resolvedUrl = resolveS3ImageUrl(path);
        if (!resolvedUrl) return;

        const extMatch = (name || path).match(/\.([a-z0-9]+)(?:[?#]|$)/i);
        const ext = extMatch ? extMatch[1].toLowerCase() : '';
        const isImage = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'].includes(ext);

        setIsFrameLoading(true);
        setPreviewDoc({
            url: resolvedUrl,
            fileName: name,
            isImage,
            fileExtension: ext || (isImage ? 'image' : 'doc'),
        });
    };

    const closeDocPreview = () => {
        setPreviewDoc(null);
        setIsFrameLoading(false);
    };

    useEffect(() => {
        if (!previewDoc) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                closeDocPreview();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [previewDoc]);

    const loadQueries = useCallback(async (page = 0, status = statusFilter, size = pageSize) => {
        setIsLoading(true);
        try {
            const res = await adminGetAllQueries({ queryStatus: status, page, size });
            setQueries(res.content || []);
            setTotalPages(res.totalPages);
            setTotalElements(res.totalElements);
        } catch (err) {
            console.error('Failed to fetch queries:', err);
        } finally {
            setIsLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => {
        setCurrentPage(0);
        loadQueries(0, statusFilter);
    }, [statusFilter]);

    useEffect(() => {
        const term = searchTerm.trim();
        if (!term) {
            if (searchWasActive.current) {
                searchWasActive.current = false;
                setCurrentPage(0);
                loadQueries(0, statusFilter);
            }
            return;
        }
        searchWasActive.current = true;

        // Ticket search must include records outside the currently visible page.
        const timeout = window.setTimeout(() => {
            setCurrentPage(0);
            loadQueries(0, statusFilter, 1000);
        }, 250);
        return () => window.clearTimeout(timeout);
    }, [searchTerm, statusFilter, loadQueries]);

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        loadQueries(page, statusFilter);
    };

    const openDetail = (query: HelpdeskQuery) => {
        setSelectedQuery(query);
        setComments('');
        setCommentError('');
        setUploadFile(null);
        setIsDetailOpen(true);
    };

    const handleUpload = async () => {
        if (!uploadFile || !selectedQuery) return;
        setIsUploading(true);
        const ticketId = selectedQuery.ticketId ?? selectedQuery.id;
        try {
            await adminUploadQueryScreenshot(getAdminId(), ticketId, uploadFile);
            setUploadFile(null);
            // Refresh query to show new doc
            const res = await adminGetAllQueries({ queryStatus: statusFilter, page: currentPage, size: pageSize });
            setQueries(res.content || []);
            const updated = res.content.find(q => (q.ticketId ?? q.id) === ticketId);
            if (updated) setSelectedQuery(updated);
        } catch (err) {
            console.error('Upload failed:', err);
        } finally {
            setIsUploading(false);
        }
    };

    const handleResolveQuery = async () => {
        if (!selectedQuery) return;
        if (!comments.trim()) {
            setCommentError('Resolution comment is required.');
            return;
        }
        setCommentError('');
        setIsResolving(true);
        const ticketId = selectedQuery.ticketId ?? selectedQuery.id;
        try {
            await adminResolveQuery(ticketId, {
                comments: comments.trim(),
            });
            setIsDetailOpen(false);
            loadQueries(currentPage, statusFilter);
        } catch (err: any) {
            console.error('Failed to resolve query:', err);
            setCommentError(err?.message || 'Failed to resolve query');
        } finally {
            setIsResolving(false);
        }
    };

    const handleUpdateQuery = async () => {
        if (!selectedQuery) return;
        if (!comments.trim()) {
            setCommentError('Comment is required.');
            return;
        }
        setCommentError('');
        setIsUpdating(true);
        const ticketId = selectedQuery.ticketId ?? selectedQuery.id;
        try {
            await adminUpdateQuery(ticketId, {
                comments: comments.trim(),
            });
            setIsDetailOpen(false);
            loadQueries(currentPage, statusFilter);
        } catch (err: any) {
            console.error('Failed to update query:', err);
            setCommentError(err?.message || 'Failed to update query');
        } finally {
            setIsUpdating(false);
        }
    };

    const normalizedSearch = searchTerm.trim().toLowerCase().replace(/^#/, '');
    const filtered = queries.filter(q => {
        if (!normalizedSearch) return true;
        return [q.name, q.randomTicketId, q.ticketId, q.id, q.email, q.number]
            .some(value => String(value ?? '').toLowerCase().replace(/^#/, '').includes(normalizedSearch));
    });

    const formatHelpdeskDate = (value?: string | null) => {
        if (!value) return '—';
        try {
            const iso = typeof value === 'string' && value.includes(' ') && !value.includes('T')
                ? value.replace(' ', 'T')
                : value;
            const date = new Date(iso);
            if (isNaN(date.getTime())) return String(value);
            return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        } catch {
            return String(value);
        }
    };

    const formatHelpdeskDateTime = (value?: string | null) => {
        if (!value) return '—';
        try {
            const iso = typeof value === 'string' && value.includes(' ') && !value.includes('T')
                ? value.replace(' ', 'T')
                : value;
            const date = new Date(iso);
            if (isNaN(date.getTime())) return String(value);
            return date.toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            });
        } catch {
            return String(value);
        }
    };

    const getStatusStyle = (status: string) => {
        if (status === 'COMPLETED') return 'bg-emerald-50 text-emerald-700 border-emerald-100';
        if (status === 'PENDING') return 'bg-amber-50 text-amber-700 border-amber-100';
        return 'bg-rose-50 text-rose-700 border-rose-100';
    };

    const columns = [
        // {
        //     header: 'S No.', key: 'id', width: '90px',
        //     render: (_: number, item: HelpdeskQuery) => (
        //         <span className="font-bold text-slate-700 tabular-nums">
        //             {searchTerm.trim() ? filtered.indexOf(item) + 1 : currentPage * pageSize + filtered.indexOf(item) + 1}
        //         </span>
        //     ),
        // },
        {
            header: 'User Info', key: 'name', width: '250px',
            render: (_: string, item: HelpdeskQuery) => (
                <div className="min-w-[220px] space-y-1 text-left text-[12px] leading-relaxed">
                    <p><span className="font-bold text-slate-500">Name:</span> {item.name || '—'}</p>
                    <p><span className="font-bold text-slate-500">Email:</span> <span className="break-all">{item.email || '—'}</span></p>
                    <p><span className="font-bold text-slate-500">Mobile:</span> {item.number || '—'}</p>
                    <p>
                        <span className="font-bold text-slate-500">Ticket ID:</span>{' '}
                        <span className="font-mono font-bold text-slate-700">{item.randomTicketId || `#${item.ticketId ?? item.id}`}</span>
                        {item.randomTicketId && (item.ticketId || item.id) ? (
                            <span className="ml-1 text-[11px] text-slate-400 font-mono">(#{item.ticketId ?? item.id})</span>
                        ) : null}
                    </p>
                    <p><span className="font-bold text-slate-500">Date:</span> {formatHelpdeskDate(item.createdAt)}</p>
                    <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="font-bold text-slate-500">Status:</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${getStatusStyle(item.queryStatus)}`}>
                            {item.queryStatus}
                        </span>
                    </div>
                </div>
            ),
        },
        {
            header: 'User Query', key: 'query', width: '320px',
            render: (_: string, item: HelpdeskQuery) => {
                const rowKey = item.ticketId ?? item.id ?? item.randomTicketId ?? '';
                const cleanQuery = formatQueryText(item.query);
                const isLong = cleanQuery.length > 180 || cleanQuery.split('\n').length > 3;
                const isExpanded = !!expandedQueries[rowKey];

                return (
                    <div className="min-w-[260px] max-w-[380px] space-y-2 text-left">
                        <div
                            className={`text-[13px] leading-relaxed text-slate-700 ${isExpanded ? 'max-h-[240px] overflow-y-auto pr-1' : ''
                                }`}
                        >
                            <p className={`whitespace-pre-wrap break-words ${!isExpanded && isLong ? 'line-clamp-4' : ''}`}>
                                {cleanQuery}
                            </p>
                        </div>

                        {isLong && (
                            <div>
                                <button
                                    type="button"
                                    onClick={(e) => toggleQueryExpand(rowKey, e)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 transition-colors cursor-pointer"
                                >
                                    {isExpanded ? (
                                        <>
                                            Show less <ChevronUp size={13} />
                                        </>
                                    ) : (
                                        <>
                                            Read more <ChevronDown size={13} />
                                        </>
                                    )}
                                </button>
                            </div>
                        )}

                        {item.userDocuments?.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {item.userDocuments.map((doc) => {
                                    const fileName = doc.fileName || doc.adminUploadedFileName || 'Document';
                                    const filePath = doc.filePath || doc.adminUploadedFilePath || '';
                                    const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico|avif)/i.test(fileName || filePath);
                                    return (
                                        <button
                                            key={doc.userDocumentId || filePath}
                                            type="button"
                                            onClick={(event) => openDocPreview(doc, event)}
                                            title={`Click to preview: ${fileName}`}
                                            className="inline-flex max-w-[190px] items-center gap-1.5 rounded-md border border-emerald-200/80 bg-emerald-50/70 px-2 py-1 text-[11px] font-medium text-emerald-800 transition-all hover:bg-emerald-100 hover:border-emerald-300 hover:shadow-xs group cursor-pointer"
                                        >
                                            {isImage ? (
                                                <ImageIcon size={11} className="shrink-0 text-emerald-600 group-hover:scale-110 transition-transform" />
                                            ) : (
                                                <Paperclip size={11} className="shrink-0 text-emerald-600 group-hover:scale-110 transition-transform" />
                                            )}
                                            <span className="truncate">{fileName}</span>
                                            <Eye size={10} className="shrink-0 text-emerald-500 opacity-60 group-hover:opacity-100 transition-opacity ml-0.5" />
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            header: 'Admin & User Replies', key: 'comments', width: '320px',
            render: (_: string | null, item: HelpdeskQuery) => {
                const pendingQueries = (item.userPendingQueries || []).filter(r => {
                    const isAdmin = String(r.resolvedBy || '').toUpperCase() === 'ADMIN';
                    const text = (r.pendingComments || r.message)?.trim();
                    if (!isAdmin && text === item.query?.trim()) return false;
                    return true;
                });
                const hasCommentsInPending = pendingQueries.some(
                    r => (r.pendingComments || r.message)?.trim() === item.comments?.trim()
                );

                return (
                    <div className="min-w-[280px] space-y-2 text-[12px]">
                        {pendingQueries.map((reply, idx) => {
                            const isAdmin = String(reply.resolvedBy || '').toUpperCase() === 'ADMIN';
                            const text = reply.pendingComments || reply.message || '—';
                            const timestamp = reply.resolvedOn || reply.createdAt;
                            return (
                                <div
                                    key={reply.id || `${reply.ticketId || item.id}-${idx}`}
                                    className={`rounded-lg border p-2 ${isAdmin
                                            ? 'border-emerald-100 bg-emerald-50/80'
                                            : 'border-blue-100 bg-blue-50/80'
                                        }`}
                                >
                                    <div className="flex items-center justify-between gap-1 mb-0.5">
                                        <p className={`font-bold ${isAdmin ? 'text-emerald-700' : 'text-blue-700'}`}>
                                            {isAdmin ? 'Admin Response' : 'User Reply'}
                                        </p>
                                        {timestamp && (
                                            <span className="text-[10px] text-slate-400">
                                                {formatHelpdeskDateTime(timestamp)}
                                            </span>
                                        )}
                                    </div>
                                    <p className="whitespace-pre-wrap text-slate-700">{text}</p>
                                </div>
                            );
                        })}

                        {item.comments && !hasCommentsInPending && (
                            <div className="rounded-lg border border-emerald-100 bg-emerald-50/80 p-2">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                    <p className="font-bold text-emerald-700">Admin Response</p>
                                    {item.resolvedOn && (
                                        <span className="text-[10px] text-slate-400">
                                            {formatHelpdeskDateTime(item.resolvedOn)}
                                        </span>
                                    )}
                                </div>
                                <p className="whitespace-pre-wrap text-slate-700">{item.comments}</p>
                            </div>
                        )}

                        {!item.comments && !pendingQueries.length && (
                            <span className="text-slate-400">No replies yet</span>
                        )}

                        {(item.resolvedBy || item.resolvedOn) && (
                            <div className="border-t border-slate-100 pt-2 text-slate-500 text-[11px] space-y-0.5">
                                {item.resolvedBy && (
                                    <p><span className="font-bold text-slate-600">Resolved By:</span> {item.resolvedBy}</p>
                                )}
                                {item.resolvedOn && (
                                    <p><span className="font-bold text-slate-600">Resolved On:</span> {formatHelpdeskDateTime(item.resolvedOn)}</p>
                                )}
                            </div>
                        )}
                    </div>
                );
            },
        },
        ...(statusFilter === 'PENDING' ? [{
            header: 'Action', key: 'queryStatus', width: '120px',
            render: (_: string, item: HelpdeskQuery) => (
                <button
                    onClick={event => { event.stopPropagation(); openDetail(item); }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition cursor-pointer bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200/60 shadow-2xs"
                >
                    Pending
                </button>
            ),
        }] : []),
    ];

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                        <HelpCircle className="text-emerald-600 shrink-0" size={22} />
                        <h1 className="text-xl font-bold text-slate-800 tracking-tight">Helpdesk</h1>
                    </div>
                    <p className="text-[13px] text-slate-400 font-medium mt-0.5 tracking-tight">
                        Manage and resolve user support queries
                    </p>
                </div>
            </div>

            {/* Status Tabs & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex gap-1 p-0.5 bg-slate-100 rounded-lg w-fit">
                    {STATUS_TABS.map(tab => (
                        <button
                            key={tab}
                            onClick={() => setStatusFilter(tab)}
                            className={`px-4 py-1.5 rounded-md text-[13px] font-bold uppercase tracking-wider transition-all ${statusFilter === tab
                                ? tab === 'COMPLETED'
                                    ? 'bg-white text-emerald-600 shadow-sm'
                                    : tab === 'PENDING'
                                        ? 'bg-white text-amber-600 shadow-sm'
                                        : 'bg-white text-rose-600 shadow-sm'
                                : 'text-slate-500 hover:text-slate-700'
                                }`}
                        >
                            {tab}
                        </button>
                    ))}
                </div>

                <div className="relative w-full sm:w-80 md:w-96 group">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-emerald-500" />
                    <input
                        type="text"
                        placeholder="Search by name, ticket ID, email or phone..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-10 py-2 sm:py-1.5 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 transition-all shadow-sm"
                    />
                    {searchTerm && (
                        <button onClick={() => setSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                            <X size={14} />
                        </button>
                    )}
                </div>
            </div>

            <div className="bg-white shadow-sm border border-slate-100 overflow-hidden">
                <Table
                    columns={columns}
                    data={filtered}
                    isLoading={isLoading}
                    emptyMessage="No queries found"
                    className="!rounded-none [&_th]:!text-left [&_td]:!text-left"
                />
                <Pagination
                    currentPage={currentPage}
                    totalPages={searchTerm.trim() ? 0 : totalPages}
                    totalElements={searchTerm.trim() ? filtered.length : totalElements}
                    size={pageSize}
                    onPageChange={handlePageChange}
                />
            </div>

            {/* Detail / Resolve Modal */}
            <Modal
                isOpen={isDetailOpen}
                onClose={() => setIsDetailOpen(false)}
                title={`Query Ticket #${selectedQuery?.randomTicketId || selectedQuery?.ticketId || selectedQuery?.id}`}
                size="lg"
                footer={
                    selectedQuery?.queryStatus === 'PENDING' ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button
                                variant="outline"
                                onClick={() => setIsDetailOpen(false)}
                                disabled={isResolving || isUpdating}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="outline"
                                onClick={handleUpdateQuery}
                                disabled={isResolving || isUpdating}
                                isLoading={isUpdating}
                                className="border-amber-300 text-amber-800 hover:bg-amber-50"
                            >
                                Pending Query
                            </Button>
                            <Button
                                onClick={handleResolveQuery}
                                disabled={isResolving || isUpdating}
                                isLoading={isResolving}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                                <CheckCircle size={14} />
                                Mark as Resolved
                            </Button>
                        </div>
                    ) : (
                        <Button variant="outline" onClick={() => setIsDetailOpen(false)}>Close</Button>
                    )
                }
            >
                {selectedQuery && (
                    <div className="space-y-5">
                        {/* User Info */}
                        {/* <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {[
                                { label: 'Name', value: selectedQuery.name },
                                { label: 'Email', value: selectedQuery.email },
                                { label: 'Phone', value: selectedQuery.number },
                                { label: 'Status', value: selectedQuery.queryStatus },
                                { label: 'Created', value: new Date(selectedQuery.createdAt).toLocaleString('en-IN') },
                                { label: 'Resolved By', value: selectedQuery.resolvedBy || '—' },
                                { label: 'Resolved On', value: selectedQuery.resolvedOn ? new Date(selectedQuery.resolvedOn).toLocaleString('en-IN') : '—' },
                            ].map(({ label, value }) => (
                                <div key={label} className="bg-slate-50 rounded-lg p-3">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">{label}</p>
                                    <p className="text-[13px] font-semibold text-slate-700 break-all">{value}</p>
                                </div>
                            ))}
                        </div> */}

                        {/* Query Text */}
                        <div>
                            <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">User Query</p>
                            <div className="max-h-[240px] overflow-y-auto bg-slate-50 border border-slate-200/70 rounded-lg p-3.5">
                                <p className="text-[13.5px] text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                                    {formatQueryText(selectedQuery.query)}
                                </p>
                            </div>
                        </div>

                        {/* Responses & Replies Thread */}
                        {(() => {
                            const modalPendingQueries = (selectedQuery.userPendingQueries || []).filter(r => {
                                const isAdmin = String(r.resolvedBy || '').toUpperCase() === 'ADMIN';
                                const text = (r.pendingComments || r.message)?.trim();
                                if (!isAdmin && text === selectedQuery.query?.trim()) return false;
                                return true;
                            });

                            const allThreadMessages = [...modalPendingQueries];
                            if (
                                selectedQuery.comments &&
                                !modalPendingQueries.some(
                                    r => (r.pendingComments || r.message)?.trim() === selectedQuery.comments?.trim()
                                )
                            ) {
                                allThreadMessages.push({
                                    id: 'final-admin-comment',
                                    resolvedBy: 'ADMIN',
                                    pendingComments: selectedQuery.comments,
                                    resolvedOn: selectedQuery.resolvedOn,
                                } as any);
                            }

                            if (!allThreadMessages.length) return null;

                            return (
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400">
                                            Responses & Reply History
                                        </p>
                                        {allThreadMessages.length > 3 && (
                                            <span className="text-[11px] text-slate-400 font-medium">
                                                {allThreadMessages.length} conversations (scrollable)
                                            </span>
                                        )}
                                    </div>
                                    <div className="space-y-2.5 max-h-[290px] overflow-y-auto pr-1.5">
                                        {allThreadMessages.map((reply, idx) => {
                                            const isAdmin = String(reply.resolvedBy || '').toUpperCase() === 'ADMIN';
                                            const text = reply.pendingComments || reply.message || '—';
                                            const timestamp = reply.resolvedOn || reply.createdAt;
                                            return (
                                                <div
                                                    key={reply.id || `${reply.ticketId || selectedQuery.id}-${idx}`}
                                                    className={`rounded-lg border p-3 ${isAdmin
                                                            ? 'border-emerald-200 bg-emerald-50/70'
                                                            : 'border-blue-200 bg-blue-50/70'
                                                        }`}
                                                >
                                                    <div className="flex items-center justify-between mb-1 gap-2">
                                                        <span className={`text-[11px] font-bold uppercase tracking-wider ${isAdmin ? 'text-emerald-700' : 'text-blue-700'
                                                            }`}>
                                                            {isAdmin ? 'Admin Response' : 'User Reply'}
                                                        </span>
                                                        {timestamp && (
                                                            <span className="text-[11px] text-slate-400">
                                                                {formatHelpdeskDateTime(timestamp)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-[13px] text-slate-700 whitespace-pre-wrap leading-relaxed">{text}</p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })()}

                        {/* Resolution Details */}
                        {(selectedQuery.resolvedBy || selectedQuery.resolvedOn) && (
                            <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-[12px] flex flex-wrap items-center gap-4 text-slate-600">
                                {selectedQuery.resolvedBy && (
                                    <div>
                                        <span className="font-bold text-slate-500">Resolved By:</span>{' '}
                                        <span className="font-semibold text-slate-800">{selectedQuery.resolvedBy}</span>
                                    </div>
                                )}
                                {selectedQuery.resolvedOn && (
                                    <div>
                                        <span className="font-bold text-slate-500">Resolved On:</span>{' '}
                                        <span className="font-semibold text-slate-800">{formatHelpdeskDateTime(selectedQuery.resolvedOn)}</span>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Attachments */}
                        {selectedQuery.userDocuments?.length > 0 && (
                            <div>
                                <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400 mb-2">User Attachments</p>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                    {selectedQuery.userDocuments.map((doc) => {
                                        const filePath = doc.filePath || doc.adminUploadedFilePath || '';
                                        const resolvedUrl = resolveS3ImageUrl(filePath);
                                        const fileName = doc.fileName || doc.adminUploadedFileName || 'Document';
                                        const isImage = /\.(jpg|jpeg|png|gif|webp|svg|bmp|ico|avif)/i.test(fileName || filePath);
                                        return (
                                            <div
                                                key={doc.userDocumentId || filePath}
                                                onClick={(e) => openDocPreview(doc, e)}
                                                className="group relative flex flex-col border border-slate-200 rounded-lg overflow-hidden hover:border-emerald-400 hover:shadow-md transition-all cursor-pointer bg-white"
                                                title={`Click to preview: ${fileName}`}
                                            >
                                                {isImage ? (
                                                    <div className="aspect-video bg-slate-50 overflow-hidden relative">
                                                        <img
                                                            src={resolvedUrl}
                                                            alt={fileName}
                                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                                        />
                                                        <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/20 transition-colors flex items-center justify-center">
                                                            <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 backdrop-blur-xs text-slate-700 text-[11px] font-semibold px-2 py-1 rounded-full shadow-sm flex items-center gap-1">
                                                                <Eye size={12} className="text-emerald-600" /> Preview
                                                            </span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <div className="aspect-video bg-slate-50 flex flex-col items-center justify-center gap-1 relative group-hover:bg-emerald-50/40 transition-colors">
                                                        <FileText size={26} className="text-slate-400 group-hover:text-emerald-600 transition-colors" />
                                                        <span className="text-[10px] uppercase font-bold text-slate-400 group-hover:text-emerald-700 tracking-wider">
                                                            {(fileName.split('.').pop() || 'DOC').toUpperCase()}
                                                        </span>
                                                        <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/10 transition-colors flex items-center justify-center">
                                                            <span className="opacity-0 group-hover:opacity-100 transition-opacity bg-white/95 backdrop-blur-xs text-slate-700 text-[11px] font-semibold px-2 py-1 rounded-full shadow-sm flex items-center gap-1">
                                                                <Eye size={12} className="text-emerald-600" /> Preview
                                                            </span>
                                                        </div>
                                                    </div>
                                                )}
                                                <div className="px-2.5 py-2 flex items-center justify-between gap-1.5 bg-white border-t border-slate-100">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <Paperclip size={11} className="text-slate-400 shrink-0" />
                                                        <span className="text-[12px] font-medium text-slate-700 truncate">{fileName}</span>
                                                    </div>
                                                    <span className="text-[10px] text-emerald-600 font-semibold shrink-0 group-hover:underline">
                                                        Preview
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Upload document / screenshot (admin) */}
                        {selectedQuery.queryStatus === 'PENDING' && (
                            <div>
                                <p className="text-[12px] font-bold uppercase tracking-wider text-slate-400 mb-2">Upload Document / Screenshot</p>
                                <div className="flex items-center gap-2">
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        accept="image/*,.pdf,.doc,.docx"
                                        className="hidden"
                                        onChange={e => setUploadFile(e.target.files?.[0] || null)}
                                    />
                                    <button
                                        onClick={() => fileRef.current?.click()}
                                        className="flex items-center gap-1.5 px-3 py-1.5 border border-dashed border-slate-300 rounded-lg text-[13px] text-slate-500 hover:border-emerald-400 hover:text-emerald-600 transition-all"
                                    >
                                        <Paperclip size={12} />
                                        {uploadFile ? uploadFile.name : 'Choose file'}
                                    </button>
                                    {uploadFile && (
                                        <Button size="sm" onClick={handleUpload} isLoading={isUploading} disabled={isUploading}>
                                            <Upload size={12} />
                                            Upload
                                        </Button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Resolve / Update Comment */}
                        {selectedQuery.queryStatus === 'PENDING' && (
                            <div>
                                <Textarea
                                    label="Admin Response / Comment *"
                                    placeholder="Enter your response to update or resolve this query..."
                                    value={comments}
                                    onChange={e => {
                                        setComments(e.target.value);
                                        if (e.target.value.trim()) setCommentError('');
                                    }}
                                    onBlur={() => {
                                        if (!comments.trim()) setCommentError('Comment is required.');
                                    }}
                                    error={commentError}
                                    required
                                    rows={3}
                                />
                            </div>
                        )}
                    </div>
                )}
            </Modal>

            {/* Document Preview Modal */}
            {previewDoc && (
                <div
                    className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-6 animate-in fade-in duration-200"
                    onClick={closeDocPreview}
                    role="dialog"
                    aria-modal="true"
                >
                    <div
                        className="relative flex flex-col w-full max-w-5xl h-[88vh] bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-100 bg-white shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600 shrink-0">
                                    {previewDoc.isImage ? <ImageIcon size={18} /> : <FileText size={18} />}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-[14px] font-bold text-slate-800 truncate" title={previewDoc.fileName}>
                                            {previewDoc.fileName}
                                        </h3>
                                        {/* <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600">
                                            {previewDoc.fileExtension.toUpperCase()}
                                        </span> */}
                                    </div>

                                </div>
                            </div>

                            {/* Header Actions */}
                            <div className="flex items-center shrink-0">
                                <button
                                    onClick={closeDocPreview}
                                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                    title="Close preview (Esc)"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        {/* Modal Body / Viewer */}
                        <div className="relative flex-1 bg-slate-100 overflow-hidden flex items-center justify-center min-h-0">
                            {/* Loading Spinner */}
                            {isFrameLoading && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50/90 backdrop-blur-xs z-10 transition-opacity">
                                    <Loader2 size={32} className="animate-spin text-emerald-600 mb-2" />
                                    <p className="text-xs font-semibold text-slate-700">Loading document preview...</p>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        {previewDoc.isImage ? 'Rendering image' : 'Connecting via Google Docs Viewer'}
                                    </p>
                                </div>
                            )}

                            {previewDoc.isImage ? (
                                <div className="w-full h-full p-4 flex items-center justify-center bg-slate-900/90 overflow-auto">
                                    <img
                                        src={previewDoc.url}
                                        alt={previewDoc.fileName}
                                        className="max-w-full max-h-full object-contain rounded-lg shadow-lg select-none"
                                        onLoad={() => setIsFrameLoading(false)}
                                        onError={() => setIsFrameLoading(false)}
                                    />
                                </div>
                            ) : (
                                <iframe
                                    src={`https://docs.google.com/gview?url=${encodeURIComponent(previewDoc.url)}&embedded=true`}
                                    title={previewDoc.fileName}
                                    className="w-full h-full border-0 bg-white"
                                    onLoad={() => setIsFrameLoading(false)}
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Helpdesk;

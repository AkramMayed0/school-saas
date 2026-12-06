'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bus,
  Download,
  IdCard,
  ImagePlus,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { exportToCsv } from '@/lib/csv';
import { Locale } from '@/lib/design-tokens';
import {
  Badge,
  Button,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  Surface,
} from '@/components/ui';
import { toast } from '@/components/ui/Toast';

interface BusAssignmentItem {
  id: string;
  stopName?: string | null;
  studentProfile: {
    id: string;
    academicCode?: string;
    district?: string | null;
    address?: string | null;
    guardianPhone?: string | null;
    user: { fullName: string };
    classroom?: { name: string; grade: { name: string } } | null;
  };
}

interface BusCustomFields {
  driverPhone?: string;
  driverNationalId?: string;
  driverIdCardImage?: string;
  notes?: string;
}

interface BusItem {
  id: string;
  plateNumber: string;
  routeName: string;
  driverName: string;
  supervisorUserId?: string | null;
  supervisorName?: string | null;
  customFields?: BusCustomFields | null;
  _count: { assignments: number; tripEvents?: number };
  assignments: BusAssignmentItem[];
}

interface StaffOption {
  id: string;
  user: { id: string; fullName: string };
  roles: { role: string }[];
}

export function TransportPanel({
  schoolId,
  students = [],
  staff = [],
  locale,
}: {
  schoolId: string;
  students?: {
    id: string;
    academicCode?: string;
    district?: string | null;
    user: { fullName: string };
    classroom?: { name: string; grade: { name: string } } | null;
  }[];
  staff?: StaffOption[];
  locale: Locale;
}) {
  const isAr = locale === 'ar';
  const [buses, setBuses] = useState<BusItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  // Create / Edit Bus Modal
  const [busModalOpen, setBusModalOpen] = useState(false);
  const [editingBus, setEditingBus] = useState<BusItem | null>(null);
  const [plateNumber, setPlateNumber] = useState('');
  const [routeName, setRouteName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverNationalId, setDriverNationalId] = useState('');
  const [driverIdCardImage, setDriverIdCardImage] = useState('');
  const [busNotes, setBusNotes] = useState('');
  const [supervisorUserId, setSupervisorUserId] = useState('');
  const [savingBus, setSavingBus] = useState(false);

  // Driver ID Card Preview Modal
  const [previewIdCard, setPreviewIdCard] = useState<{
    driverName: string;
    imageUrl: string;
  } | null>(null);

  // Passengers & Trip Events Modal
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [assignStudentId, setAssignStudentId] = useState('');
  const [stopName, setStopName] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [recordingEventId, setRecordingEventId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await apiFetch<BusItem[]>('/transport/buses', { schoolId });
      setBuses(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load buses');
    } finally {
      setLoading(false);
    }
  }, [schoolId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedBus = useMemo(
    () => buses.find((b) => b.id === selectedBusId) ?? null,
    [buses, selectedBusId],
  );

  const availableStudents = useMemo(() => {
    if (!selectedBus) return students;
    const assignedIds = new Set(selectedBus.assignments.map((a) => a.studentProfile.id));
    return students.filter((s) => !assignedIds.has(s.id));
  }, [students, selectedBus]);

  useEffect(() => {
    if (selectedBus && availableStudents[0]) {
      setAssignStudentId((prev) =>
        availableStudents.some((s) => s.id === prev) ? prev : availableStudents[0].id,
      );
    } else if (!selectedBus || availableStudents.length === 0) {
      setAssignStudentId('');
    }
  }, [selectedBus, availableStudents]);

  const stats = useMemo(() => {
    const totalBuses = buses.length;
    const totalRiders = buses.reduce((s, b) => s + b._count.assignments, 0);
    const totalEvents = buses.reduce((s, b) => s + (b._count.tripEvents ?? 0), 0);
    return { totalBuses, totalRiders, totalEvents };
  }, [buses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return buses;
    return buses.filter(
      (b) =>
        b.routeName.toLowerCase().includes(q) ||
        b.plateNumber.toLowerCase().includes(q) ||
        b.driverName.toLowerCase().includes(q),
    );
  }, [buses, search]);

  function openCreateBus() {
    setEditingBus(null);
    setPlateNumber('');
    setRouteName('');
    setDriverName('');
    setDriverPhone('');
    setDriverNationalId('');
    setDriverIdCardImage('');
    setBusNotes('');
    setSupervisorUserId('');
    setBusModalOpen(true);
  }

  function openEditBus(bus: BusItem) {
    setEditingBus(bus);
    setPlateNumber(bus.plateNumber);
    setRouteName(bus.routeName);
    setDriverName(bus.driverName);
    setDriverPhone(bus.customFields?.driverPhone ?? '');
    setDriverNationalId(bus.customFields?.driverNationalId ?? '');
    setDriverIdCardImage(bus.customFields?.driverIdCardImage ?? '');
    setBusNotes(bus.customFields?.notes ?? '');
    setSupervisorUserId(bus.supervisorUserId ?? '');
    setBusModalOpen(true);
  }

  function handleIdCardFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error(
        isAr
          ? 'حجم صورة الهوية يجب أن لا يتجاوز 2 ميجابايت'
          : 'ID card image must be under 2 MB',
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDriverIdCardImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitBusForm(e: React.FormEvent) {
    e.preventDefault();
    setSavingBus(true);
    const customFields: BusCustomFields = {
      ...(driverPhone.trim() ? { driverPhone: driverPhone.trim() } : {}),
      ...(driverNationalId.trim()
        ? { driverNationalId: driverNationalId.trim() }
        : {}),
      ...(driverIdCardImage ? { driverIdCardImage } : {}),
      ...(busNotes.trim() ? { notes: busNotes.trim() } : {}),
    };
    try {
      if (editingBus) {
        await apiFetch(`/transport/buses/${editingBus.id}`, {
          method: 'PATCH',
          schoolId,
          body: JSON.stringify({
            plateNumber,
            routeName,
            driverName,
            supervisorUserId: supervisorUserId || null,
            customFields: Object.keys(customFields).length > 0 ? customFields : null,
          }),
        });
        toast.success(
          isAr
            ? 'تم تحديث بيانات الحافلة والسائق دون التأثير على الطلاب'
            : 'Bus and driver updated (students preserved)',
        );
      } else {
        await apiFetch('/transport/buses', {
          method: 'POST',
          schoolId,
          body: JSON.stringify({
            plateNumber,
            routeName,
            driverName,
            ...(supervisorUserId ? { supervisorUserId } : {}),
            ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
          }),
        });
        toast.success(isAr ? 'تمت إضافة الحافلة بنجاح' : 'Bus added');
      }
      setBusModalOpen(false);
      setEditingBus(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save bus');
    } finally {
      setSavingBus(false);
    }
  }

  async function removeBus(id: string) {
    try {
      await apiFetch(`/transport/buses/${id}`, { method: 'DELETE', schoolId });
      toast.success(isAr ? 'تم حذف الحافلة' : 'Bus deleted');
      if (selectedBusId === id) setSelectedBusId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete bus');
    }
  }

  async function handleAssignStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBus || !assignStudentId) return;
    setAssigning(true);
    try {
      await apiFetch(`/transport/buses/${selectedBus.id}/assign`, {
        method: 'POST',
        schoolId,
        body: JSON.stringify({
          studentProfileId: assignStudentId,
          stopName: stopName.trim() || undefined,
        }),
      });
      toast.success(isAr ? 'تمت إضافة الطالب للحافلة' : 'Student assigned to bus');
      setStopName('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign student');
    } finally {
      setAssigning(false);
    }
  }

  async function handleUnassignStudent(studentProfileId: string) {
    if (!selectedBus) return;
    try {
      await apiFetch(`/transport/buses/${selectedBus.id}/assign/${studentProfileId}`, {
        method: 'DELETE',
        schoolId,
      });
      toast.success(isAr ? 'تمت إزالة الطالب من الحافلة' : 'Student removed');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove student');
    }
  }

  async function handleTripEvent(
    studentProfileId: string,
    studentName: string,
    eventType: 'BOARDED' | 'DROPPED_OFF',
  ) {
    if (!selectedBus) return;
    setRecordingEventId(`${studentProfileId}-${eventType}`);
    try {
      await apiFetch(`/transport/buses/${selectedBus.id}/events`, {
        method: 'POST',
        schoolId,
        body: JSON.stringify({ studentProfileId, eventType }),
      });
      toast.success(
        eventType === 'BOARDED'
          ? isAr
            ? `تم تسجيل صعود ${studentName} للحافلة`
            : `${studentName} boarded`
          : isAr
            ? `تم تسجيل نزول ${studentName} من الحافلة`
            : `${studentName} dropped off`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record trip event');
    } finally {
      setRecordingEventId(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={isAr ? 'النقل المدرسي والباصات' : 'School Transport'}
        subtitle={
          isAr
            ? 'إدارة الحافلات والمسارات وتوزيع الطلاب ومتابعة الصعود والنزول'
            : 'Manage buses, routes, student riders, and boarding events'
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <Surface className="p-3.5 flex items-center justify-between">
          <div>
            <span className="block text-[11px] text-academic-muted">
              {isAr ? 'عدد الحافلات' : 'Total Buses'}
            </span>
            <span className="text-[20px] font-semibold font-mono text-academic-text">
              {stats.totalBuses}
            </span>
          </div>
          <Bus className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
        </Surface>
        <Surface className="p-3.5 flex items-center justify-between">
          <div>
            <span className="block text-[11px] text-academic-muted">
              {isAr ? 'الطلاب المشتركون' : 'Assigned Riders'}
            </span>
            <span className="text-[20px] font-semibold font-mono text-academic-primary">
              {stats.totalRiders}
            </span>
          </div>
          <Users className="w-4 h-4 text-academic-primary" strokeWidth={1.75} />
        </Surface>
        <Surface className="p-3.5 flex items-center justify-between">
          <div>
            <span className="block text-[11px] text-academic-muted">
              {isAr ? 'حركات الصعود والنزول' : 'Trip Events'}
            </span>
            <span className="text-[20px] font-semibold font-mono text-[#846E3E]">
              {stats.totalEvents}
            </span>
          </div>
          <MapPin className="w-4 h-4 text-[#846E3E]" strokeWidth={1.75} />
        </Surface>
      </div>

      {/* Unified Control Bar */}
      <Surface className="p-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative w-64">
          <Search
            className="w-3.5 h-3.5 text-academic-muted absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <Input
            placeholder={isAr ? 'بحث بالمسار أو اللوحة أو السائق...' : 'Search bus, route, driver...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="ps-8 h-8 text-[12px]"
          />
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" onClick={openCreateBus}>
            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'حافلة جديدة' : 'Add Bus'}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={filtered.length === 0}
            onClick={() =>
              exportToCsv(
                `transport-buses-${new Date().toISOString().slice(0, 10)}.csv`,
                isAr
                  ? ['المسار', 'رقم اللوحة', 'السائق', 'عدد الركاب']
                  : ['Route', 'Plate', 'Driver', 'Riders'],
                filtered.map((b) => [
                  b.routeName,
                  b.plateNumber,
                  b.driverName,
                  String(b._count.assignments),
                ]),
              )
            }
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isAr ? 'تصدير' : 'Export'}</span>
          </Button>
        </div>
      </Surface>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingState />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={isAr ? 'لا توجد حافلات مسجلة' : 'No buses registered'}
          description={
            isAr
              ? 'اضغط على "حافلة جديدة" لإضافة حافلة ومسار وتوزيع الطلاب عليها.'
              : 'Click "Add Bus" to register a bus and assign students.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((bus) => (
            <Surface key={bus.id} className="p-3.5 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[14px] font-semibold text-academic-text">
                      {bus.routeName}
                    </h3>
                    <Badge tone="neutral">{bus.plateNumber}</Badge>
                  </div>
                  <p className="text-[12px] text-academic-muted">
                    {isAr ? 'السائق:' : 'Driver:'}{' '}
                    <span className="font-medium text-academic-text">{bus.driverName}</span>
                    {bus.customFields?.driverPhone && (
                      <span className="ms-2 font-mono text-[11px]">
                        · {bus.customFields.driverPhone}
                      </span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {bus.supervisorName && (
                      <Badge tone="primary">
                        <UserCheck className="w-3 h-3 me-1 inline" strokeWidth={1.75} />
                        {isAr ? `المشرف: ${bus.supervisorName}` : `Sup: ${bus.supervisorName}`}
                      </Badge>
                    )}
                    {bus.customFields?.driverNationalId && (
                      <Badge tone="neutral">
                        {isAr
                          ? `هوية: ${bus.customFields.driverNationalId}`
                          : `ID: ${bus.customFields.driverNationalId}`}
                      </Badge>
                    )}
                    {bus.customFields?.driverIdCardImage && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewIdCard({
                            driverName: bus.driverName,
                            imageUrl: bus.customFields!.driverIdCardImage!,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-academic-border bg-academic-bg text-[11px] font-medium text-academic-primary hover:bg-academic-selected transition-colors"
                      >
                        <IdCard className="w-3 h-3" strokeWidth={1.75} />
                        <span>{isAr ? 'صورة الهوية' : 'ID Card'}</span>
                      </button>
                    )}
                  </div>
                  {bus.customFields?.notes && (
                    <p className="text-[11px] text-academic-muted line-clamp-1">
                      {bus.customFields.notes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditBus(bus)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] font-medium text-academic-muted hover:text-academic-primary hover:bg-academic-selected transition-colors"
                    title={isAr ? 'تعديل / تغيير السائق' : 'Edit / Change Driver'}
                  >
                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{isAr ? 'تغيير السائق' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBus(bus.id)}
                    className="p-1.5 rounded-[4px] text-academic-muted hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                    title={isAr ? 'حذف' : 'Delete'}
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-academic-border">
                <Badge tone={bus._count.assignments > 0 ? 'primary' : 'neutral'}>
                  {isAr ? `${bus._count.assignments} طالب` : `${bus._count.assignments} riders`}
                </Badge>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setSelectedBusId(bus.id)}
                >
                  <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{isAr ? 'الركاب والرحلات' : 'Riders & Trips'}</span>
                </Button>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Create / Edit Bus Modal */}
      <Modal
        open={busModalOpen}
        title={
          editingBus
            ? isAr
              ? 'تعديل بيانات الحافلة'
              : 'Edit Bus'
            : isAr
              ? 'إضافة حافلة جديدة'
              : 'Add New Bus'
        }
        onClose={() => {
          setBusModalOpen(false);
          setEditingBus(null);
        }}
      >
        <form onSubmit={submitBusForm} className="space-y-3">
          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'اسم المسار / الحي' : 'Route Name'}
            </label>
            <Input
              required
              placeholder={isAr ? 'مثال: مسار حي النرجس والياسمين' : 'Route name'}
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'رقم اللوحة' : 'Plate Number'}
              </label>
              <Input
                required
                placeholder="أ ب ج 1234"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'اسم السائق' : 'Driver Name'}
              </label>
              <Input
                required
                placeholder={isAr ? 'أبو فهد' : 'Driver name'}
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'جوال السائق (اختياري)' : 'Driver Phone'}
              </label>
              <Input
                placeholder="05xxxxxxxx"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium mb-1">
                {isAr ? 'رقم الهوية / الرخصة' : 'National ID / License'}
              </label>
              <Input
                placeholder={isAr ? '10xxxxxxxx' : 'ID / License No.'}
                value={driverNationalId}
                onChange={(e) => setDriverNationalId(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr
                ? 'المشرف / المعلم المسؤول عن الحافلة (اختياري)'
                : 'Bus Supervisor / Teacher (optional)'}
            </label>
            <Select
              value={supervisorUserId}
              onChange={(e) => setSupervisorUserId(e.target.value)}
            >
              <option value="">
                {isAr ? '— بدون مشرف —' : '— No supervisor —'}
              </option>
              {staff.map((m) => {
                const roleNames = m.roles.map((r) => r.role).join(', ');
                return (
                  <option key={m.user.id} value={m.user.id}>
                    {m.user.fullName} ({roleNames})
                  </option>
                );
              })}
            </Select>
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'صورة الهوية الشخصية للسائق' : 'Driver Personal ID Card Image'}
            </label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-academic-border bg-academic-bg text-[12px] font-medium text-academic-text hover:bg-academic-selected cursor-pointer transition-colors">
                <ImagePlus className="w-3.5 h-3.5 text-academic-primary" strokeWidth={1.75} />
                <span>
                  {driverIdCardImage
                    ? isAr
                      ? 'تغيير صورة الهوية'
                      : 'Change ID Image'
                    : isAr
                      ? 'رفع صورة الهوية'
                      : 'Upload ID Image'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleIdCardFileChange}
                  className="hidden"
                />
              </label>
              {driverIdCardImage && (
                <button
                  type="button"
                  onClick={() => setDriverIdCardImage('')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] text-[11px] text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <X className="w-3 h-3" strokeWidth={1.75} />
                  <span>{isAr ? 'إزالة' : 'Remove'}</span>
                </button>
              )}
            </div>
            {driverIdCardImage && (
              <div className="mt-2 rounded-[6px] border border-academic-border overflow-hidden bg-academic-bg p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={driverIdCardImage}
                  alt={isAr ? 'صورة الهوية الشخصية' : 'Driver ID Card'}
                  className="max-h-36 w-full object-contain rounded-[4px]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1">
              {isAr ? 'ملاحظات إضافية (اختياري)' : 'Additional Notes (optional)'}
            </label>
            <Input
              placeholder={isAr ? 'مثال: نقطة التجمع، وقت الانطلاق...' : 'Notes...'}
              value={busNotes}
              onChange={(e) => setBusNotes(e.target.value)}
            />
          </div>

          <Button type="submit" size="sm" disabled={savingBus} className="w-full">
            {savingBus
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : editingBus
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : isAr
                  ? 'إضافة الحافلة'
                  : 'Add Bus'}
          </Button>
        </form>
      </Modal>

      {/* Bus Passengers & Trip Events Modal */}
      <Modal
        open={Boolean(selectedBus)}
        title={
          selectedBus
            ? isAr
              ? `${selectedBus.routeName} (${selectedBus.plateNumber})`
              : `${selectedBus.routeName} (${selectedBus.plateNumber})`
            : ''
        }
        onClose={() => setSelectedBusId(null)}
      >
        {selectedBus && (
          <div className="space-y-4">
            <div className="p-2.5 rounded-[4px] border border-academic-border bg-academic-surface flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="space-y-0.5">
                <p className="text-academic-text">
                  <span className="text-academic-muted">{isAr ? 'السائق:' : 'Driver:'}</span>{' '}
                  <span className="font-semibold">{selectedBus.driverName}</span>
                  {selectedBus.supervisorName && (
                    <span className="ms-2 text-academic-primary">
                      · {isAr ? `المشرف: ${selectedBus.supervisorName}` : `Sup: ${selectedBus.supervisorName}`}
                    </span>
                  )}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => openEditBus(selectedBus)}
              >
                <Pencil className="w-3 h-3" strokeWidth={1.75} />
                <span>{isAr ? 'تغيير السائق / المشرف' : 'Change Driver / Supervisor'}</span>
              </Button>
            </div>

            {/* Assign Student Form */}
            <form
              onSubmit={handleAssignStudent}
              className="p-2.5 rounded-[4px] border border-academic-border bg-academic-bg/40 space-y-2"
            >
              <p className="text-[11px] font-semibold text-academic-text">
                {isAr ? 'إضافة طالب للحافلة' : 'Assign Student to Bus'}
              </p>
              {availableStudents.length === 0 ? (
                <p className="text-[11px] text-academic-muted">
                  {isAr
                    ? 'جميع الطلاب النشطين مسجلون بالفعل في هذه الحافلة.'
                    : 'All active students are already assigned to this bus.'}
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[160px]">
                    <Select
                      value={assignStudentId}
                      onChange={(e) => setAssignStudentId(e.target.value)}
                      className="h-8 text-[12px]"
                    >
                      {availableStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.user.fullName}
                          {s.district ? ` (${s.district})` : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Input
                    placeholder={isAr ? 'نقطة التوقف (اختياري)' : 'Stop name (optional)'}
                    value={stopName}
                    onChange={(e) => setStopName(e.target.value)}
                    className="w-36 h-8 text-[12px]"
                  />
                  <Button type="submit" size="sm" disabled={assigning}>
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>{assigning ? '...' : isAr ? 'إضافة' : 'Add'}</span>
                  </Button>
                </div>
              )}
            </form>

            {/* Riders List + Quick Boarding/Drop-off */}
            <div className="space-y-2">
              <p className="text-[12px] font-semibold text-academic-text">
                {isAr
                  ? `قائمة الركاب (${selectedBus.assignments.length})`
                  : `Bus Riders (${selectedBus.assignments.length})`}
              </p>

              {selectedBus.assignments.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-academic-muted">
                  {isAr ? 'لا يوجد طلاب مسجلون في هذه الحافلة بعد.' : 'No students assigned yet.'}
                </p>
              ) : (
                <div className="space-y-2 max-h-[50vh] overflow-y-auto pe-1">
                  {selectedBus.assignments.map((a) => {
                    const st = a.studentProfile;
                    const locationText =
                      a.stopName || st.district || st.address || (isAr ? 'غير محدد' : 'N/A');
                    return (
                      <Surface key={a.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-[13px] font-semibold text-academic-text">
                            {st.user.fullName}
                            {st.classroom && (
                              <span className="text-[11px] font-normal text-academic-muted ms-1.5">
                                ({st.classroom.grade.name} — {st.classroom.name})
                              </span>
                            )}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-academic-muted">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" strokeWidth={1.75} />
                              <span>{locationText}</span>
                            </span>
                            {st.guardianPhone && (
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Phone className="w-3 h-3" strokeWidth={1.75} />
                                <span>{st.guardianPhone}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={recordingEventId === `${st.id}-BOARDED`}
                            onClick={() =>
                              handleTripEvent(st.id, st.user.fullName, 'BOARDED')
                            }
                            title={isAr ? 'تسجيل صعود الحافلة' : 'Record boarding'}
                          >
                            <ArrowUpRight className="w-3 h-3 text-emerald-700" strokeWidth={2} />
                            <span>{isAr ? 'صعود' : 'Board'}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={recordingEventId === `${st.id}-DROPPED_OFF`}
                            onClick={() =>
                              handleTripEvent(st.id, st.user.fullName, 'DROPPED_OFF')
                            }
                            title={isAr ? 'تسجيل نزول من الحافلة' : 'Record drop-off'}
                          >
                            <ArrowDownLeft className="w-3 h-3 text-amber-700" strokeWidth={2} />
                            <span>{isAr ? 'نزول' : 'Drop'}</span>
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleUnassignStudent(st.id)}
                            className="p-1.5 rounded-[4px] text-academic-muted hover:text-red-600 hover:bg-red-50 transition-colors"
                            title={isAr ? 'إزالة من الحافلة' : 'Remove'}
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      </Surface>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Driver ID Card Preview Modal */}
      <Modal
        open={Boolean(previewIdCard)}
        title={
          previewIdCard
            ? isAr
              ? `الهوية الشخصية — ${previewIdCard.driverName}`
              : `ID Card — ${previewIdCard.driverName}`
            : ''
        }
        onClose={() => setPreviewIdCard(null)}
      >
        {previewIdCard && (
          <div className="rounded-[6px] border border-academic-border overflow-hidden bg-academic-bg p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewIdCard.imageUrl}
              alt={previewIdCard.driverName}
              className="max-h-[70vh] w-full object-contain rounded-[4px]"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

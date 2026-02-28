import { useState, useEffect, FormEvent } from 'react';
import { Calendar, Clock, Users, MapPin, Plus, Trash2, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Room, Booking } from './types';
import { db } from './firebase';
import { 
  collection, 
  getDocs, 
  addDoc, 
  deleteDoc, 
  doc, 
  query, 
  where, 
  orderBy,
  setDoc,
  onSnapshot
} from 'firebase/firestore';

export default function App() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    user_name: '',
    title: '',
    attendees: 1,
    date: new Date().toISOString().split('T')[0],
    selectedSlots: [] as string[]
  });

  const timeSlots = [
    '09:00-10:00',
    '10:00-11:00',
    '11:00-12:00',
    '12:00-13:00',
    '13:00-14:00',
    '14:00-15:00',
    '15:00-16:00',
    '16:00-17:00',
    '17:00-18:00'
  ];

  useEffect(() => {
    // Seed rooms with fixed IDs to prevent duplicates
    const seedRooms = async () => {
      const roomsCol = collection(db, 'rooms');
      const initialRooms = [
        { id: "room_small", name: "ห้องเล็ก", capacity: 6, location: "", amenities: "", image_url: "https://picsum.photos/seed/small-room/800/600" },
        { id: "room_medium", name: "ห้องกลาง(ร.5)", capacity: 12, location: "", amenities: "", image_url: "https://picsum.photos/seed/medium-room/800/600" },
        { id: "room_large", name: "ห้องใหญ่", capacity: 25, location: "", amenities: "", image_url: "https://picsum.photos/seed/large-room/800/600" }
      ];
      
      const fixedIds = initialRooms.map(r => r.id);

      // Cleanup: Delete any room that is not in our fixed list
      const snapshot = await getDocs(roomsCol);
      for (const roomDoc of snapshot.docs) {
        if (!fixedIds.includes(roomDoc.id)) {
          await deleteDoc(doc(db, 'rooms', roomDoc.id));
        }
      }

      // Ensure fixed rooms exist or are updated
      for (const room of initialRooms) {
        const { id, ...data } = room;
        await setDoc(doc(db, 'rooms', id), data);
      }
    };

    seedRooms();

    // Listen for rooms
    const unsubscribeRooms = onSnapshot(collection(db, 'rooms'), (snapshot) => {
      const roomsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as unknown as Room));
      // Sort to keep order consistent
      roomsData.sort((a, b) => a.capacity - b.capacity);
      setRooms(roomsData);
      setLoading(false);
    });

    // Listen for bookings
    const q = query(collection(db, 'bookings'), orderBy('start_time', 'asc'));
    const unsubscribeBookings = onSnapshot(q, (snapshot) => {
      const bookingsData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as unknown as Booking));
      setBookings(bookingsData);
    });

    return () => {
      unsubscribeRooms();
      unsubscribeBookings();
    };
  }, []);

  const handleBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;

    if (formData.selectedSlots.length === 0) {
      alert('กรุณาเลือกช่วงเวลาอย่างน้อย 1 ช่วง');
      return;
    }

    if (formData.attendees > selectedRoom.capacity) {
      alert(`ไม่สามารถจองห้องนี้ได้เพราะจำนวนเกินโควตาห้อง (สูงสุด ${selectedRoom.capacity} คน)`);
      return;
    }

    // Sort slots to get start and end
    const sortedSlots = [...formData.selectedSlots].sort((a, b) => {
      return timeSlots.indexOf(a) - timeSlots.indexOf(b);
    });

    // Check if consecutive
    for (let i = 0; i < sortedSlots.length - 1; i++) {
      const currentIdx = timeSlots.indexOf(sortedSlots[i]);
      const nextIdx = timeSlots.indexOf(sortedSlots[i+1]);
      if (nextIdx !== currentIdx + 1) {
        alert('กรุณาเลือกช่วงเวลาที่ต่อเนื่องกัน');
        return;
      }
    }

    const startTime = sortedSlots[0].split('-')[0];
    const endTime = sortedSlots[sortedSlots.length - 1].split('-')[1];
    const start = `${formData.date}T${startTime}:00`;
    const end = `${formData.date}T${endTime}:00`;

    // Conflict check (Client-side filtering to avoid index requirement)
    const bookingsCol = collection(db, 'bookings');
    const q = query(
      bookingsCol, 
      where('room_id', '==', selectedRoom.id)
    );
    
    const snapshot = await getDocs(q);
    const hasConflict = snapshot.docs.some(doc => {
      const data = doc.data();
      // Check if the requested time overlaps with any existing booking for this room
      return (start < data.end_time && end > data.start_time);
    });

    if (hasConflict) {
      alert('ช่วงเวลานี้มีการจองแล้ว');
      return;
    }

    try {
      await addDoc(bookingsCol, {
        room_id: selectedRoom.id,
        room_name: selectedRoom.name,
        user_name: formData.user_name,
        title: formData.title,
        attendees: formData.attendees,
        start_time: start,
        end_time: end
      });

      setIsBookingModalOpen(false);
      setFormData({
        user_name: '',
        title: '',
        attendees: 1,
        date: new Date().toISOString().split('T')[0],
        selectedSlots: []
      });
    } catch (err: any) {
      alert('การจองล้มเหลว: ' + err.message);
    }
  };

  const toggleSlot = (slot: string) => {
    setFormData(prev => {
      const isSelected = prev.selectedSlots.includes(slot);
      if (isSelected) {
        return { ...prev, selectedSlots: prev.selectedSlots.filter(s => s !== slot) };
      } else {
        return { ...prev, selectedSlots: [...prev.selectedSlots, slot] };
      }
    });
  };

  const deleteBooking = async (id: string) => {
    if (!confirm('คุณแน่ใจหรือไม่ว่าต้องการยกเลิกการจองนี้?')) return;
    try {
      await deleteDoc(doc(db, 'bookings', id));
    } catch (err) {
      alert('ไม่สามารถลบการจองได้');
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-orange-50 flex items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-600"></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-orange-50 text-slate-900 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-orange-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="bg-orange-600 p-2 rounded-lg shadow-lg shadow-orange-200">
              <Calendar className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-orange-900">ระบบจองห้องประชุม</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-orange-700 font-medium hidden sm:inline">เวลาทำการ: 09:00 - 18:00 น.</span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Rooms List */}
          <div className="lg:col-span-2 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold flex items-center gap-2 text-orange-900">
                <Users className="w-5 h-5 text-orange-600" />
                ห้องประชุมทั้งหมด
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {rooms.map((room) => (
                <motion.div
                  key={room.id}
                  whileHover={{ y: -4 }}
                  className="bg-white rounded-2xl border border-orange-100 overflow-hidden shadow-sm hover:shadow-md transition-all"
                >
                  <div className="h-48 overflow-hidden relative">
                    <img
                      src={room.image_url}
                      alt={room.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-4 right-4 bg-orange-600 text-white px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1 shadow-lg">
                      <Users className="w-3 h-3" />
                      ไม่เกิน {room.capacity} คน
                    </div>
                  </div>
                  <div className="p-5">
                    <h3 className="text-lg font-bold mb-1 text-slate-800">{room.name}</h3>
                    {room.location && (
                      <div className="flex items-center gap-1 text-orange-600 text-sm mb-3">
                        <MapPin className="w-4 h-4" />
                        {room.location}
                      </div>
                    )}
                    {room.amenities && (
                      <p className="text-xs text-slate-400 mb-4 line-clamp-1">
                        {room.amenities}
                      </p>
                    )}
                    <button
                      onClick={() => {
                        setSelectedRoom(room);
                        setFormData(prev => ({ ...prev, selectedSlots: [] }));
                        setIsBookingModalOpen(true);
                      }}
                      className="w-full bg-orange-600 hover:bg-orange-700 text-white py-2.5 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 shadow-lg shadow-orange-100"
                    >
                      <Plus className="w-4 h-4" />
                      จองห้องนี้
                    </button>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Recent Bookings */}
          <div className="space-y-6">
            <h2 className="text-lg font-semibold flex items-center gap-2 text-orange-900">
              <Clock className="w-5 h-5 text-orange-600" />
              รายการจองล่าสุด
            </h2>
            <div className="space-y-4">
              {bookings.length === 0 ? (
                <div className="bg-white rounded-2xl border border-orange-100 p-8 text-center">
                  <AlertCircle className="w-8 h-8 text-orange-200 mx-auto mb-2" />
                  <p className="text-slate-400 text-sm">ยังไม่มีการจองในขณะนี้</p>
                </div>
              ) : (
                bookings.map((booking) => (
                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    key={booking.id}
                    className="bg-white rounded-2xl border border-orange-100 p-4 shadow-sm border-l-4 border-l-orange-500"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-bold text-orange-700">{booking.title}</h4>
                      <button
                        onClick={() => deleteBooking(booking.id)}
                        className="text-slate-300 hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="space-y-2 text-sm text-slate-600">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-orange-400" />
                        {new Date(booking.start_time).toLocaleDateString('th-TH', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-orange-400" />
                        {new Date(booking.start_time).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} - 
                        {new Date(booking.end_time).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-orange-400" />
                        {booking.room_name} ({booking.attendees} คน)
                      </div>
                      <div className="text-[10px] text-slate-400">
                        จองโดย: {booking.user_name}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Booking Modal */}
      <AnimatePresence>
        {isBookingModalOpen && selectedRoom && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBookingModalOpen(false)}
              className="absolute inset-0 bg-orange-950/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl w-full max-w-md relative z-10 overflow-hidden"
            >
              <div className="bg-orange-600 p-6 text-white">
                <div className="flex justify-between items-center mb-2">
                  <h3 className="text-xl font-bold">จองห้องประชุม</h3>
                  <button onClick={() => setIsBookingModalOpen(false)} className="hover:bg-white/20 p-1 rounded-full transition-colors">
                    <X className="w-6 h-6" />
                  </button>
                </div>
                <p className="text-orange-100 text-sm">ห้อง: {selectedRoom.name} (ไม่เกิน {selectedRoom.capacity} คน)</p>
              </div>
              
              <form onSubmit={handleBooking} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">ชื่อผู้จอง</label>
                    <input
                      required
                      type="text"
                      value={formData.user_name}
                      onChange={(e) => setFormData({ ...formData, user_name: e.target.value })}
                      className="w-full bg-orange-50/50 border border-orange-100 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                      placeholder="ระบุชื่อของคุณ"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">จำนวนผู้เข้าประชุม</label>
                    <input
                      required
                      type="number"
                      min="1"
                      value={formData.attendees}
                      onChange={(e) => setFormData({ ...formData, attendees: parseInt(e.target.value) || 0 })}
                      className="w-full bg-orange-50/50 border border-orange-100 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">หัวข้อการประชุม</label>
                  <input
                    required
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="w-full bg-orange-50/50 border border-orange-100 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                    placeholder="เช่น ประชุมทีมประจำสัปดาห์"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">วันที่</label>
                  <input
                    required
                    type="date"
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full bg-orange-50/50 border border-orange-100 rounded-xl px-4 py-2.5 focus:ring-2 focus:ring-orange-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">เลือกช่วงเวลา (เลือกได้มากกว่า 1 ช่วงที่ต่อเนื่องกัน)</label>
                  <div className="grid grid-cols-3 gap-2">
                    {timeSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => toggleSlot(slot)}
                        className={`py-2 px-1 text-[10px] font-bold rounded-lg border transition-all ${
                          formData.selectedSlots.includes(slot)
                            ? 'bg-orange-600 border-orange-600 text-white shadow-md'
                            : 'bg-white border-orange-100 text-orange-700 hover:border-orange-300'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="bg-orange-50 p-3 rounded-xl border border-orange-100">
                  <p className="text-[10px] text-orange-700 leading-tight">
                    * ระบบเปิดจองรายชั่วโมง ตั้งแต่เวลา 09:00 น. ถึง 18:00 น. เท่านั้น
                  </p>
                </div>
                <button
                  type="submit"
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white py-3 rounded-xl font-bold shadow-lg shadow-orange-200 transition-all flex items-center justify-center gap-2 mt-4"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  ยืนยันการจอง
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="bg-white border-t border-orange-100 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-orange-400 text-sm font-medium">© 2024 ระบบจองห้องประชุมออนไลน์ - ธีมสีส้มสดใส</p>
        </div>
      </footer>
    </div>
  );
}

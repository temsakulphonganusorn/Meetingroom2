export interface Room {
  id: string;
  name: string;
  capacity: number;
  location: string;
  amenities: string;
  image_url: string;
}

export interface Booking {
  id: string;
  room_id: string;
  room_name?: string;
  user_name: string;
  title: string;
  attendees: number;
  start_time: string;
  end_time: string;
}

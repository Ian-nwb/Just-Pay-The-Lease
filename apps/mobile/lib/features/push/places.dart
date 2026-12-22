import '../../core/json.dart';
import '../../core/session.dart';

/// The screen a notification is about, or null when there is nothing more to show.
/// Works for alerts on the phone and for the list inside the app: both carry the same fields.
String? placeFor(Role? role, Json note) {
  final about = note.str('refModel'), id = note.str('refId'), work = role == Role.landlord || role == Role.manager;
  // Chats open the same way for everyone.
  if (id.isNotEmpty) {
    switch (about) {
      case 'MessageThread': return '/chat/thread/$id';
      case 'MarketConversation': return '/chat/market/$id';
      case 'HomeInquiry': return '/chat/inquiry/$id';
    }
  }
  if (about == 'StayBookingRequest') return role == Role.landlord ? '/work/bookings' : '/bookings';
  return switch (role) {
    Role.resident => switch (note.str('type')) {
      'maintenance' => about == 'Ticket' && id.isNotEmpty ? '/repairs/$id' : '/repairs',
      'payment' => '/payments',
      'lease' || 'compliance' => '/papers',
      'announcement' => '/announcements',
      _ => null,
    },
    Role.landlord || Role.manager || Role.technician => switch (note.str('type')) {
      'maintenance' => about == 'Ticket' && id.isNotEmpty ? '/work/repairs/$id' : role == Role.technician ? '/home' : '/work/repairs',
      'payment' when work => about == 'Payment' && id.isNotEmpty ? '/work/rent/$id' : about.startsWith('Land') ? null : '/work/rent',
      _ => null,
    },
    Role.business => about.startsWith('Land') ? '/home' : null,
    _ => null,
  };
}

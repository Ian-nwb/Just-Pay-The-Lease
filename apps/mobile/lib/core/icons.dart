import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';

/// The app's own line icons, drawn on a 24px grid.
enum Ic {
  search('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.500-3.500"/>'),
  door('<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18M15 12v1"/>'),
  chat('<path d="M4 5h16v11H9l-5 4z"/>'),
  user('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.600-6 8-6s8 2 8 6"/>'),
  bell('<path d="M6 16V10a6 6 0 0 1 12 0v6l2 2H4zM10 21h4"/>'),
  back('<path d="m15 5-7 7 7 7"/>'),
  next('<path d="m9 5 7 7-7 7"/>'),
  save('<path d="M6 3h12v18l-6-4.500L6 21z"/>'),
  camera('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>'),
  send('<path d="M12 20V5M5 12l7-7 7 7"/>'),
  wrench('<path d="M14.500 6.500a4.500 4.500 0 0 1 5.800 5.800L17 9l-2 2 3.300 3.300M14.500 6.500 4 17a2.100 2.100 0 0 0 3 3l7.500-7.500"/>'),
  file('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13h6M9 17h6"/>'),
  calendar('<path d="M4 6h16v15H4zM4 10h16M8 3v4M16 3v4"/>'),
  eye('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20 20 4"/>'),
  check('<path d="m5 12.500 4.500 4.500L19 7"/>'),
  filter('<path d="M4 7h16M7 12h10M10 17h4"/>'),
  upload('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'),
  close('<path d="M6 6l12 12M18 6 6 18"/>'),
  plus('<path d="M12 5v14M5 12h14"/>'),
  minus('<path d="M5 12h14"/>'),
  phone('<path d="M5 4h4l1.500 5L8 10.500a12 12 0 0 0 5.500 5.500l1.500-2.500 5 1.500v4c0 1-1 1.500-2 1.500C10.500 20 4 13.500 3.500 6c0-1 .5-2 1.500-2z"/>'),
  building('<path d="M5 21V4h10v17M15 9h4v12M3 21h18M8.500 8h3M8.500 12h3M8.500 16h3"/>'),
  people('<circle cx="9" cy="8.500" r="3.500"/><path d="M2.500 20c0-3.500 3-5.500 6.500-5.500s6.500 2 6.500 5.500M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.900c2.200.7 3.500 2.500 3.500 5.100"/>'),
  coins('<path d="M3 6h18v12H3zM7 6a4 4 0 0 1-4 4M17 6a4 4 0 0 0 4 4M7 18a4 4 0 0 0-4-4M17 18a4 4 0 0 1 4-4"/><circle cx="12" cy="12" r="2.500"/>'),
  signOut('<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>'),
  copy('<path d="M9 9h11v11H9zM15 9V4H4v11h5"/>'),
  car('<path d="M4 17v-5l2.500-6h11l2.500 6v5zM4 12h16M6 17v2.500M18 17v2.500M7.500 14.500h1M15.500 14.500h1"/>'),
  lock('<path d="M5 11h14v10H5zM8 11V7.500a4 4 0 0 1 8 0V11"/>'),
  megaphone('<path d="M4 10v4h3l9 5V5L7 10zM19.500 9.500a4 4 0 0 1 0 5M8 14l1 5.500"/>'),
  swap('<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>');

  const Ic(this.paths);
  final String paths;
}

class AppIcon extends StatelessWidget {
  const AppIcon(this.icon, {super.key, required this.color, this.size = 24, this.weight = 1.8, this.filled = false});
  final Ic icon;
  final Color color;
  final double size, weight;
  final bool filled;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${filled ? '#000' : 'none'}" stroke="#000" stroke-width="$weight" stroke-linecap="round" stroke-linejoin="round">${icon.paths}</svg>',
      width: size, height: size, colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
    ),
  );
}

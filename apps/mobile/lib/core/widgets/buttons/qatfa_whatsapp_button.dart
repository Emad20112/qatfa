import 'package:flutter/material.dart';

import '../../theme/app_colors.dart';
import '../../theme/app_spacing.dart';
import '../../utils/whatsapp_helper.dart';

/// زر مراسلة وحجز الواتساب الفوري المجهز (WhatsApp Action Button)
/// يفتح فورياً محادثة الواتساب مع المقاوتي برسالة استفسار وحجز مجهزة تتضمن كود وتفاصيل الحجز
class QatfaWhatsAppButton extends StatelessWidget {
  final String phoneNumber;
  final String? dropTitle;
  final String? price;
  final String? bookingCode;
  final String? qatType;
  final String? qualityGrade;
  final String? sellerName;
  final String? marketName;
  final String? stallLocation;
  final String? harvestTime;
  final String? buyerName;
  final String? buyerPhone;
  final String? customMessage;
  final String label;
  final double height;
  final double? width;
  final bool isCompact;
  final VoidCallback? onPressed;

  const QatfaWhatsAppButton({
    super.key,
    required this.phoneNumber,
    this.dropTitle,
    this.price,
    this.bookingCode,
    this.qatType,
    this.qualityGrade,
    this.sellerName,
    this.marketName,
    this.stallLocation,
    this.harvestTime,
    this.buyerName,
    this.buyerPhone,
    this.customMessage,
    this.label = 'حجز واتساب',
    this.height = 42.0,
    this.width,
    this.isCompact = false,
    this.onPressed,
  });

  Future<void> _launchWhatsApp(BuildContext context) async {
    final String message;

    if (customMessage != null && customMessage!.trim().isNotEmpty) {
      message = customMessage!;
    } else if (dropTitle != null) {
      final code =
          bookingCode ?? WhatsAppBookingHelper.generateBookingCode('DROP');
      message = WhatsAppBookingHelper.buildDropBookingMessage(
        bookingCode: code,
        dropTitle: dropTitle!,
        qatType: qatType ?? dropTitle!,
        qualityGrade: qualityGrade ?? 'ممتاز',
        price: price ?? 'حسب الاتفاق',
        sellerName: sellerName ?? 'المقاوتي',
        marketName: marketName ?? 'السوق الشعبي',
        stallLocation: stallLocation,
        harvestTime: harvestTime,
        buyerName: buyerName,
        buyerPhone: buyerPhone,
      );
    } else {
      message = 'السلام عليكم ورحمة الله يا غالي، أستفسر عن القطفة المعروضة في منصة قطفة، هل لا زالت متوفرة؟';
    }

    await WhatsAppBookingHelper.launchWhatsApp(
      phoneNumber: phoneNumber,
      message: message,
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;

    return SizedBox(
      height: height,
      width: width,
      child: ElevatedButton(
        onPressed: onPressed ?? () => _launchWhatsApp(context),
        style: ElevatedButton.styleFrom(
          backgroundColor: colors.whatsapp,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: EdgeInsets.symmetric(
            horizontal: isCompact ? AppSpacing.s10 : AppSpacing.s16,
          ),
          shape: const RoundedRectangleBorder(
            borderRadius: AppSpacing.radiusFull,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const Icon(
              Icons.chat_bubble_outline_rounded,
              size: 18,
              color: Colors.white,
            ),
            const SizedBox(width: AppSpacing.s6),
            Text(
              label,
              style: TextStyle(
                color: Colors.white,
                fontSize: isCompact ? 12 : 13.5,
                fontWeight: FontWeight.bold,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

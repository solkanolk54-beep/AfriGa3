import { jsPDF } from 'jspdf';

export function downloadCompletionCertificatePdf(params: {
  learnerName: string;
  courseTitle: string;
  instructorName: string;
  certificateId: string;
  completedAt: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();

  // Outer botanical green frame
  doc.setFillColor(248, 250, 248);
  doc.rect(0, 0, width, height, 'F');
  doc.setDrawColor(20, 83, 45);
  doc.setLineWidth(2.5);
  doc.rect(12, 12, width - 24, height - 24);
  doc.setDrawColor(180, 83, 9);
  doc.setLineWidth(0.8);
  doc.rect(16, 16, width - 32, height - 32);

  // Header
  doc.setTextColor(20, 83, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.text('AfriGa3 — Agricultural Empowerment Academy', width / 2, 42, { align: 'center' });

  doc.setTextColor(180, 83, 9);
  doc.setFontSize(14);
  doc.text('CERTIFICATE OF COMPLETION · ATTESTATION DE REUSSITE', width / 2, 54, { align: 'center' });

  // Recipient
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.text('This certifies that / Certifie que', width / 2, 76, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text(params.learnerName || 'AfriGa3 Farmer', width / 2, 92, { align: 'center' });

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.text('has successfully completed 100% of the agricultural training program:', width / 2, 108, { align: 'center' });

  doc.setTextColor(20, 83, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(params.courseTitle, width / 2, 122, { align: 'center', maxWidth: 230 });

  // Metadata footer
  const formattedDate = new Date(params.completedAt).toISOString().slice(0, 10);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text(`Instructor: ${params.instructorName}`, 34, 164);
  doc.text(`Issue Date: ${formattedDate}`, width / 2, 164, { align: 'center' });
  doc.text(`Verification ID: ${params.certificateId}`, width - 34, 164, { align: 'right' });

  doc.save(`AfriGa3-Certificate-${params.certificateId}.pdf`);
}

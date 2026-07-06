import { IsEnum } from 'class-validator';
import { DocumentClassification } from '../../domain/document-classification';

export class UpdateClassificationDto {
  @IsEnum(DocumentClassification)
  classification!: DocumentClassification;
}

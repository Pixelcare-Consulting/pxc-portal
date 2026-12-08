'use client';

import * as React from 'react';

import { PlaceholderPlugin, UploadErrorCode } from '@platejs/media/react';
import { usePluginOption } from 'platejs/react';
import { toast } from 'sonner';

export function MediaUploadToast() {
  useUploadErrorToast();

  return null;
}

const useUploadErrorToast = () => {
  const uploadError = usePluginOption(PlaceholderPlugin, 'error');

  React.useEffect(() => {
    if (!uploadError) return;

    const { code, data } = uploadError;

    switch (code) {
      case UploadErrorCode.INVALID_FILE_SIZE: {
        toast.error(
          `${data.files.map((f) => f.name).join(', ')} has an invalid size`
        );

        break;
      }
      case UploadErrorCode.INVALID_FILE_TYPE: {
        toast.error(
          `${data.files.map((f) => f.name).join(', ')} is not a supported file type`
        );

        break;
      }
      case UploadErrorCode.TOO_LARGE: {
        toast.error(
          `${data.files.map((f) => f.name).join(', ')} must be ${data.maxFileSize} or less`
        );

        break;
      }
      case UploadErrorCode.TOO_LESS_FILES: {
        toast.error(
          `Add at least ${data.minFileCount} ${data.fileType} files`
        );

        break;
      }
      case UploadErrorCode.TOO_MANY_FILES: {
        toast.error(
          `You can add up to ${data.maxFileCount} files at a time`
        );

        break;
      }
    }
  }, [uploadError]);
};

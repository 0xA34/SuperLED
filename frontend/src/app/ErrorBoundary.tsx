import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from '@/shared/ui/States';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Chặn lỗi render để không trắng trang; có nút thử lại. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Không console.log theo quy ước dự án; chỉ giữ lại thông tin lỗi để hiển thị.
    void error;
    void info;
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-lg py-16">
          <ErrorState
            title="Giao diện gặp lỗi không mong muốn"
            description={this.state.error.message}
            onRetry={() => this.setState({ error: null })}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

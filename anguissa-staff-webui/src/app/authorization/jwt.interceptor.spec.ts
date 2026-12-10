import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor', () => {
  let http: HttpClient;
  let httpTestingController: HttpTestingController;
  let authService: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', [
      'getToken',
      'isTokenExpired',
      'logout',
      'handleBackendDisconnected',
    ]);
    authService.getToken.and.returnValue('valid-token');
    authService.isTokenExpired.and.returnValue(false);

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: authService },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('preserves the session when the API returns a gateway error', () => {
    let responseError: unknown;
    http.get('/api/mikrotik/waha/sendText').subscribe({
      error: (error: unknown) => {
        responseError = error;
      },
    });

    httpTestingController.expectOne('/api/mikrotik/waha/sendText').flush(
      { message: 'Échec de l’envoi via WAHA.' },
      { status: 502, statusText: 'Bad Gateway' }
    );

    expect(responseError).toBeTruthy();
    expect(authService.logout).not.toHaveBeenCalled();
    expect(authService.handleBackendDisconnected).not.toHaveBeenCalled();
  });
});
